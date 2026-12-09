package com.scoophub.stock.dto

import com.scoophub.stock.vo.BacktestRunRow
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.LocalDate

/** POST /api/stock/backtest/runs 요청. mode=walk_forward(기본) 은 격자 탐색, params 를 주면 그 조합만. 저장 안 하려면 save=false */
data class BacktestRunIn(
    val strategyId: String,
    val mode: String = "walk_forward",
    val params: Map<String, Double> = emptyMap(),
    val grid: Map<String, List<Double>> = emptyMap(),
    val cost: Double = 0.001,
    val trainDays: Int = 756,
    val testDays: Int = 252,
    /** 비우면 관심종목 전체. 채우면 그 종목만(섹터·임의 부분 유니버스 실험) */
    val tickers: List<String> = emptyList(),
    /** false 면 저장하지 않고 결과만 돌려준다(야간 탐색 — 수천 건을 쌓지 않기 위해) */
    val save: Boolean = true,
    /** 기록에 남기는 메모(탐색 라벨 등). 저장할 때만 의미 */
    val note: String = "",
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

/** POST /api/stock/backtest/evaluate 요청 — 저장하지 않는 격자 일괄 평가. params 는 해당 축을 그 값으로 고정한다 */
data class BacktestEvaluateIn(
    val strategyId: String,
    val grid: Map<String, List<Double>> = emptyMap(),
    val params: Map<String, Double> = emptyMap(),
    val tickers: List<String> = emptyList(),
    val cost: Double = 0.001,
    val trainDays: Int = 756,
    val testDays: Int = 252,
    /** 이 날부터 시작하는 검정 창은 최종 검증 구간으로 따로 집계한다 — 탐색은 그 앞 선택 구간만 본다 */
    val splitDate: LocalDate? = null,
)
