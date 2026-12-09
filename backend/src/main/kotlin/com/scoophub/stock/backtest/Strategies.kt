package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle
import java.time.LocalDate

/** 전략 레지스트리 — id → 전략. 새 전략은 여기만 추가하면 API·walk-forward 가 따라온다. */
object Strategies {
    val all: List<Strategy> =
        listOf(
            GoldenCrossStrategy(),
            MaPriceStrategy(),
            DonchianBreakoutStrategy(),
            Rsi2RevertStrategy(),
            BollingerLowerStrategy(),
            VolBandBreakoutStrategy(),
            MomentumRankStrategy(),
            EmaCrossStrategy(),
            HighProximityStrategy(),
        )

    fun get(id: String): Strategy =
        all.firstOrNull { it.id == id } ?: throw IllegalArgumentException("unknown strategy: $id")

    /** 격자의 데카르트 곱 — 비어 있으면 기본값 1 조합. 조합 수 상한 초과 시 예외(실수 방지) */
    fun combos(
        strategy: Strategy,
        override: Map<String, List<Double>> = emptyMap(),
        replaceGrid: Boolean = false,
    ): List<Map<String, Double>> {
        // replaceGrid=true 이면 override 가 격자 전체를 대신한다(탐색이 기본 격자의 축을 빼고 싶을 때)
        val grid = if (replaceGrid) override else strategy.grid + override
        if (grid.isEmpty()) return listOf(strategy.defaults)
        var combos = listOf(emptyMap<String, Double>())
        for ((key, values) in grid) {
            combos = combos.flatMap { c -> values.map { v -> c + (key to v) } }
            if (combos.size > 2000) throw IllegalArgumentException("grid too large for ${strategy.id}: >2000")
        }
        return combos.map { strategy.defaults + it }
    }
}

/** 유니버스(종목 → 캔들)와 공통 캘린더를 만든다. 캘린더는 절반 이상 종목이 거래한 날만 — 단축 거래일 소수 종목의 공백 제거 */
object Universe {
    data class Frame(val dates: List<LocalDate>, val universe: Map<String, List<Candle>>)

    fun frame(raw: Map<String, List<Candle>>): Frame {
        val counts = HashMap<LocalDate, Int>()
        raw.values.forEach { cs -> cs.forEach { counts[it.date] = (counts[it.date] ?: 0) + 1 } }
        val half = raw.size / 2.0 // 절반 "초과" 종목이 거래한 날만
        val dates = counts.filter { it.value > half }.keys.sorted()
        return Frame(dates, raw)
    }
}
