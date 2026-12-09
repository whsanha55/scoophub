package com.scoophub.stock.backtest

import com.scoophub.stock.dto.BacktestRunIn
import com.scoophub.stock.dto.BacktestRunOut
import com.scoophub.stock.dto.StrategyOut
import com.scoophub.stock.repository.BacktestRunQueryRepository
import com.scoophub.stock.repository.StockCandleRepository
import com.scoophub.stock.repository.StockWatchlistRepository
import com.scoophub.stock.vo.BacktestRunRow
import com.scoophub.stock.vo.Candle
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/** 백테스트 오케스트레이션 — 유니버스 적재 → 실행 → 저장 → 조회 */
@Service
class BacktestService(
    private val candleRepository: StockCandleRepository,
    private val watchlistRepository: StockWatchlistRepository,
    private val runRepository: BacktestRunQueryRepository,
    private val json: JsonMapper,
    private val clock: Clock,
) {
    fun strategies(): List<StrategyOut> = Strategies.all.map { s ->
        StrategyOut(s.id, s.family, s.description, s.crossSectional, s.defaults, s.grid)
    }

    /** 관심종목 전체의 11년 일봉(200일 워밍업 포함) → 공통 캘린더. 실행마다 적재(약 10초) */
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
    fun run(req: BacktestRunIn): BacktestRunOut {
        val started = System.nanoTime()
        val strategy = Strategies.get(req.strategyId)
        val frame = frame()
        val engine = BacktestEngine(req.cost)
        val metrics = mutableMapOf<String, Any?>()
        val detail = mutableMapOf<String, Any?>()
        val equity: List<Pair<LocalDate, Double>>
        val params: Map<String, Double>
        var benchmarkDaily: List<Pair<LocalDate, Double>> = emptyList()
        when (req.mode) {
            "full" -> {
                params = strategy.defaults + req.params
                val result = engine.run(
                    frame,
                    strategy.positions(frame.universe, frame.dates, params),
                    !strategy.crossSectional,
                )
                val benchmark = engine.buyAndHold(frame)
                benchmarkDaily = benchmark.daily
                metrics["full"] = result.stats
                metrics["benchmark"] = benchmark.stats
                metrics["turnover_per_year"] = result.turnoverPerYear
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
                benchmarkDaily = wf.benchmarkDaily
                metrics["oos"] = wf.oos
                metrics["benchmark_oos"] = wf.benchmarkOos
                metrics["full_sample"] = wf.fullSampleStats
                metrics["overfit_gap_sharpe"] = wf.fullSampleStats.sharpe - wf.oos.sharpe
                metrics["train_avg_sharpe"] =
                    wf.windows.map { it.trainStats.sharpe }.takeIf { it.isNotEmpty() }?.average()
                metrics["windows"] = wf.windows.size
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
        detail["benchmark_equity"] = Metrics.equityCurve(benchmarkDaily)
        val durationMs = ((System.nanoTime() - started) / 1_000_000).toInt()
        val saved =
            runRepository.insert(
                BacktestRunRow(
                    id = 0,
                    strategyId = strategy.id,
                    family = strategy.family,
                    mode = req.mode,
                    params = json.writeValueAsString(params),
                    grid = json.writeValueAsString(req.grid),
                    metrics = json.writeValueAsString(metrics),
                    equity = json.writeValueAsString(equity.map { listOf<Any>(it.first.toString(), it.second) }),
                    detail = json.writeValueAsString(detail),
                    startDate = equity.firstOrNull()?.first,
                    endDate = equity.lastOrNull()?.first,
                    tickers = frame.universe.size,
                    durationMs = durationMs,
                    createdAt = clock.instant(),
                ),
            )
        log.info {
            "backtest ${strategy.id} ${req.mode} run=${saved.id} in ${durationMs}ms (tickers=${frame.universe.size})"
        }
        return BacktestRunOut.from(saved, json)
    }

    fun list(limit: Int): List<BacktestRunOut> = runRepository.findAll(limit.coerceIn(1, 100)).map {
        BacktestRunOut.from(it, json)
    }

    fun find(id: Long): BacktestRunOut? = runRepository.findById(id)?.let { BacktestRunOut.from(it, json) }

    companion object {
        private val SEOUL = java.time.ZoneId.of("Asia/Seoul")
    }
}
