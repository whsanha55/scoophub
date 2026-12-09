package com.scoophub.stock.backtest

import com.scoophub.stock.repository.StockCandleRepository
import com.scoophub.stock.repository.StockWatchlistRepository
import com.scoophub.stock.vo.Candle
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.json.JsonMapper
import java.sql.Date
import java.time.Clock
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/** 저장된 실행 한 건 — API 응답 그대로 쓴다(equity 는 목록에선 비움) */
data class BacktestRunRecord(
    val id: Long,
    val strategyId: String,
    val family: String,
    val mode: String,
    val params: Map<String, Double>,
    val grid: Map<String, List<Double>>,
    val metrics: Map<String, Any?>,
    val equity: List<List<Any>>,
    val detail: Map<String, Any?>,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val tickers: Int,
    val durationMs: Int,
    val createdAt: java.time.Instant,
)

/** 백테스트 오케스트레이션 — 유니버스 적재 → 실행 → 저장 */
@Service
class BacktestService(
    private val candleRepository: StockCandleRepository,
    private val watchlistRepository: StockWatchlistRepository,
    private val jdbc: JdbcClient,
    private val json: JsonMapper,
    private val clock: Clock,
) {
    data class Request(
        val strategyId: String,
        val mode: String = "walk_forward",
        val params: Map<String, Double> = emptyMap(),
        val grid: Map<String, List<Double>> = emptyMap(),
        val cost: Double = 0.001,
        val trainDays: Int = 756,
        val testDays: Int = 252,
    )

    fun strategyInfos(): List<Map<String, Any?>> = Strategies.all.map {
        mapOf(
            "id" to it.id,
            "family" to it.family,
            "description" to it.description,
            "cross_sectional" to it.crossSectional,
            "defaults" to it.defaults,
            "grid" to it.grid,
        )
    }

    /** 관심종목 전체의 11년 일봉(200일 워밍업 포함) → 공통 캘린더 */
    fun frame(): Universe.Frame {
        val tickers = watchlistRepository.findByIsActiveOrderByAddedAt().map { it.ticker }
        val today = LocalDate.ofInstant(clock.instant(), SEOUL)
        val raw = candleRepository.findByTickerInAndIntervalAndDateBetween(tickers, "1D", today.minusYears(11), today)
            .groupBy({
                it.ticker
            }) { Candle(it.ticker, it.interval, it.date, it.open, it.high, it.low, it.close, it.volume) }
        return Universe.frame(raw)
    }

    @Transactional
    fun run(req: Request): BacktestRunRecord {
        val started = System.nanoTime()
        val strategy = Strategies.get(req.strategyId)
        val frame = frame()
        val engine = BacktestEngine(req.cost)
        val metrics: Map<String, Any?>
        val equity: List<Pair<LocalDate, Double>>
        val detail: MutableMap<String, Any?> = mutableMapOf()
        val params: Map<String, Double>
        when (req.mode) {
            "full" -> {
                params = strategy.defaults + req.params
                val pos = strategy.positions(frame.universe, frame.dates, params)
                val result = engine.run(frame, pos, !strategy.crossSectional)
                metrics =
                    mapOf(
                        "full" to result.stats,
                        "benchmark" to engine.buyAndHold(frame).stats,
                        "turnover_per_year" to result.turnoverPerYear,
                    )
                equity = Metrics.equityCurve(result.daily)
            }

            "walk_forward" -> {
                // params 지정이 있으면 그 조합 하나만, 없으면 전략 격자(또는 요청 격자)
                val combos = if (req.params.isNotEmpty()) {
                    listOf(
                        strategy.defaults + req.params,
                    )
                } else {
                    Strategies.combos(strategy, req.grid)
                }
                val wf = WalkForward(engine, req.trainDays, req.testDays).run(frame, strategy, combos)
                params = wf.fullSampleBest
                metrics =
                    mapOf(
                        "oos" to wf.oos,
                        "benchmark_oos" to wf.benchmarkOos,
                        "full_sample" to wf.fullSampleStats,
                        "overfit_gap_sharpe" to (wf.fullSampleStats.sharpe - wf.oos.sharpe),
                        "train_avg_sharpe" to
                            wf.windows.map { it.trainStats.sharpe }.takeIf { it.isNotEmpty() }?.average(),
                        "windows" to wf.windows.size,
                    )
                detail["windows"] =
                    wf.windows.map {
                        mapOf(
                            "train" to "${it.trainStart}~${it.trainEnd}",
                            "test" to "${it.testStart}~${it.testEnd}",
                            "best" to it.best,
                            "train_sharpe" to it.trainStats.sharpe,
                            "test_sharpe" to it.testStats.sharpe,
                            "test_cagr" to it.testStats.cagr,
                            "test_max_drawdown" to it.testStats.maxDrawdown,
                        )
                    }
                detail["pick_counts"] = wf.pickCounts
                equity = Metrics.equityCurve(wf.oosDaily)
            }

            else -> throw IllegalArgumentException("mode must be full or walk_forward")
        }
        val durationMs = ((System.nanoTime() - started) / 1_000_000).toInt()
        val id = save(strategy, req, params, metrics, equity, detail, frame.universe.size, durationMs)
        log.info {
            "backtest ${strategy.id} ${req.mode}: ${metrics.keys} in ${durationMs}ms (tickers=${frame.universe.size})"
        }
        return requireNotNull(find(id))
    }

    fun list(limit: Int): List<BacktestRunRecord> = jdbc.sql(
        """
            SELECT id, strategy_id, family, mode, params, grid, metrics, '[]'::jsonb AS equity, detail,
                   start_date, end_date, tickers, duration_ms, created_at
            FROM backtest_run ORDER BY id DESC LIMIT :limit
        """.trimIndent(),
    ).param("limit", limit.coerceIn(1, 100)).query(::mapRow).list()

    fun find(id: Long): BacktestRunRecord? =
        jdbc.sql(rowSql + " WHERE id = :id").param("id", id).query(::mapRow).optional().orElse(null)

    private val rowSql =
        """
        SELECT id, strategy_id, family, mode, params, grid, metrics, equity, detail,
               start_date, end_date, tickers, duration_ms, created_at
        FROM backtest_run
        """.trimIndent()

    private fun save(
        strategy: Strategy,
        req: Request,
        params: Map<String, Double>,
        metrics: Map<String, Any?>,
        equity: List<Pair<LocalDate, Double>>,
        detail: Map<String, Any?>,
        tickers: Int,
        durationMs: Int,
    ): Long {
        val equityJson = equity.map { listOf<Any>(it.first.toString(), it.second) }
        return jdbc.sql(
            """
            INSERT INTO backtest_run (strategy_id, family, mode, params, grid, metrics, equity, detail, start_date, end_date, tickers, duration_ms)
            VALUES (:strategy, :family, :mode, :params::jsonb, :grid::jsonb, :metrics::jsonb, :equity::jsonb, :detail::jsonb, :start, :end, :tickers, :duration)
            RETURNING id
            """.trimIndent(),
        )
            .param("strategy", strategy.id)
            .param("family", strategy.family)
            .param("mode", req.mode)
            .param("params", json.writeValueAsString(params))
            .param("grid", json.writeValueAsString(req.grid))
            .param("metrics", json.writeValueAsString(metrics))
            .param("equity", json.writeValueAsString(equityJson))
            .param("detail", json.writeValueAsString(detail))
            .param("start", equity.firstOrNull()?.first?.let { Date.valueOf(it) })
            .param("end", equity.lastOrNull()?.first?.let { Date.valueOf(it) })
            .param("tickers", tickers)
            .param("duration", durationMs)
            .query(Long::class.java)
            .single()
    }

    @Suppress("UNCHECKED_CAST")
    private fun mapRow(rs: java.sql.ResultSet, rowIndex: Int): BacktestRunRecord = BacktestRunRecord(
        id = rs.getLong("id"),
        strategyId = rs.getString("strategy_id"),
        family = rs.getString("family"),
        mode = rs.getString("mode"),
        params = json.readValue(rs.getString("params"), Map::class.java) as Map<String, Double>,
        grid = json.readValue(rs.getString("grid"), Map::class.java) as Map<String, List<Double>>,
        metrics = json.readValue(rs.getString("metrics"), Map::class.java) as Map<String, Any?>,
        equity = json.readValue(rs.getString("equity"), List::class.java) as List<List<Any>>,
        detail = json.readValue(rs.getString("detail"), Map::class.java) as Map<String, Any?>,
        startDate = rs.getDate("start_date")?.toLocalDate(),
        endDate = rs.getDate("end_date")?.toLocalDate(),
        tickers = rs.getInt("tickers"),
        durationMs = rs.getInt("duration_ms"),
        createdAt = rs.getObject("created_at", java.time.OffsetDateTime::class.java).toInstant(),
    )

    companion object {
        private val SEOUL = java.time.ZoneId.of("Asia/Seoul")
    }
}
