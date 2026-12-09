package com.scoophub.stock.repository

import com.scoophub.stock.vo.BacktestRunRow
import org.springframework.jdbc.core.RowMapper
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.sql.Date
import java.time.LocalDate

/** backtest_run 기록 — 실행 1건 저장·목록(equity 제외)·상세 */
@Repository
class BacktestRunQueryRepository(private val jdbcClient: JdbcClient) {
    private val columns =
        listOf(
            "id",
            "strategy_id",
            "family",
            "mode",
            "params",
            "grid",
            "metrics",
            "equity",
            "detail",
            "start_date",
            "end_date",
            "tickers",
            "duration_ms",
            "created_at",
        ).joinToString(", ")

    private val rowMapper = RowMapper { rs, _ ->
        BacktestRunRow(
            id = rs.getLong("id"),
            strategyId = rs.getString("strategy_id"),
            family = rs.getString("family"),
            mode = rs.getString("mode"),
            params = rs.getString("params"),
            grid = rs.getString("grid"),
            metrics = rs.getString("metrics"),
            equity = rs.getString("equity"),
            detail = rs.getString("detail"),
            startDate = rs.getDate("start_date")?.toLocalDate(),
            endDate = rs.getDate("end_date")?.toLocalDate(),
            tickers = rs.getInt("tickers"),
            durationMs = rs.getInt("duration_ms"),
            createdAt = rs.getTimestamp("created_at").toInstant(),
        )
    }

    /** 새 실행 저장. params·grid·metrics·equity·detail 은 JSON 문자열 */
    fun insert(row: BacktestRunRow): BacktestRunRow = jdbcClient.sql(
        """
            INSERT INTO backtest_run (strategy_id, family, mode, params, grid, metrics, equity, detail, start_date, end_date, tickers, duration_ms)
            VALUES (:strategyId, :family, :mode, :params::jsonb, :grid::jsonb, :metrics::jsonb, :equity::jsonb, :detail::jsonb,
                    :startDate, :endDate, :tickers, :durationMs)
            RETURNING $columns
        """.trimIndent(),
    )
        .param("strategyId", row.strategyId)
        .param("family", row.family)
        .param("mode", row.mode)
        .param("params", row.params)
        .param("grid", row.grid)
        .param("metrics", row.metrics)
        .param("equity", row.equity)
        .param("detail", row.detail)
        .param("startDate", row.startDate?.let { Date.valueOf(it) })
        .param("endDate", row.endDate?.let { Date.valueOf(it) })
        .param("tickers", row.tickers)
        .param("durationMs", row.durationMs)
        .query(rowMapper)
        .single()

    /** 최신순. equity 는 용량 때문에 빈 배열로 */
    fun findAll(limit: Int): List<BacktestRunRow> = jdbcClient.sql(
        """
            SELECT id, strategy_id, family, mode, params, grid, metrics, '[]'::jsonb AS equity, detail,
                   start_date, end_date, tickers, duration_ms, created_at
            FROM backtest_run ORDER BY id DESC LIMIT :limit
        """.trimIndent(),
    )
        .param("limit", limit)
        .query(rowMapper)
        .list()

    fun findById(id: Long): BacktestRunRow? = jdbcClient.sql("SELECT $columns FROM backtest_run WHERE id = :id")
        .param("id", id)
        .query(rowMapper)
        .list()
        .firstOrNull()
}
