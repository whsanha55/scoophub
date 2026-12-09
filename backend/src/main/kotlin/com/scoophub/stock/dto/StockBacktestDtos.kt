package com.scoophub.stock.dto

import com.scoophub.stock.vo.BacktestRunRow
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper

/** POST /api/stock/backtest/runs 요청. mode=walk_forward(기본) 은 격자 탐색, params 를 주면 그 조합만 */
data class BacktestRunIn(
    val strategyId: String,
    val mode: String = "walk_forward",
    val params: Map<String, Double> = emptyMap(),
    val grid: Map<String, List<Double>> = emptyMap(),
    val cost: Double = 0.001,
    val trainDays: Int = 756,
    val testDays: Int = 252,
)

/** 실행 1건 응답. JSONB 열(params·grid·metrics·equity·detail)은 저장된 JSON 을 그대로 내린다 */
data class BacktestRunOut(
    val id: Long,
    val strategyId: String,
    val family: String,
    val mode: String,
    val params: JsonNode,
    val grid: JsonNode,
    val metrics: JsonNode,
    val equity: JsonNode,
    val detail: JsonNode,
    val startDate: String?,
    val endDate: String?,
    val tickers: Int,
    val durationMs: Int,
    val createdAt: String,
) {
    companion object {
        fun from(row: BacktestRunRow, json: JsonMapper) = BacktestRunOut(
            id = row.id,
            strategyId = row.strategyId,
            family = row.family,
            mode = row.mode,
            params = json.readTree(row.params),
            grid = json.readTree(row.grid),
            metrics = json.readTree(row.metrics),
            equity = json.readTree(row.equity),
            detail = json.readTree(row.detail),
            startDate = row.startDate?.toString(),
            endDate = row.endDate?.toString(),
            tickers = row.tickers,
            durationMs = row.durationMs,
            createdAt = row.createdAt.toString(),
        )
    }
}

/** GET /api/stock/backtest/strategies 항목 */
data class StrategyOut(
    val id: String,
    val family: String,
    val description: String,
    val crossSectional: Boolean,
    val defaults: Map<String, Double>,
    val grid: Map<String, List<Double>>,
)
