package com.scoophub.stock.backtest

import com.scoophub.stock.BacktestStats
import java.time.LocalDate

/**
 * Walk-forward — train(기본 3년) 창에서 격자 파라미터를 Sharpe 로 고르고, 바로 뒤 test(1년) 창에서 평가한다.
 * 창을 1년씩 밀며 이어서 OOS 일별 수익을 꿰고 지표를 낸다. 학습 성적과 OOS 의 차이가 과적합의 크기.
 * full-sample 최적(전 구간에서 가장 좋은 파라미터)도 함께 내서 "전체 구간 최적화가 얼마나 낙관적인지" 비교한다.
 */
class WalkForward(
    private val engine: BacktestEngine,
    val trainDays: Int = 756,
    val testDays: Int = 252,
    private val minTradesPerYear: Double = 1.0,
) {
    data class Window(
        val trainStart: LocalDate,
        val trainEnd: LocalDate,
        val testStart: LocalDate,
        val testEnd: LocalDate,
        val best: Map<String, Double>,
        val trainStats: BacktestStats,
        val testStats: BacktestStats,
    )

    data class Summary(
        val oos: BacktestStats,
        val benchmarkOos: BacktestStats,
        val fullSampleBest: Map<String, Double>,
        val fullSampleStats: BacktestStats,
        val windows: List<Window>,
        /** 파라미터별 선택 횟수 — 자주 바뀌면 불안정 */
        val pickCounts: Map<String, Map<Double, Int>>,
        val oosDaily: List<Pair<LocalDate, Double>>,
        /** 단순 보유 벤치마크의 OOS 일별(검정 구간만 이어서) — 그래프 비교용 */
        val benchmarkDaily: List<Pair<LocalDate, Double>>,
    )

    fun run(frame: Universe.Frame, strategy: Strategy, combos: List<Map<String, Double>>): Summary {
        val dates = frame.dates
        val scale = !strategy.crossSectional
        val positionsByCombo = combos.associateWith { strategy.positions(frame.universe, dates, it) }
        val windows = mutableListOf<Window>()
        val oosDaily = mutableListOf<Pair<LocalDate, Double>>()
        val picks = mutableListOf<Map<String, Double>>()
        var t0 = 0
        while (t0 + trainDays + testDays <= dates.size) {
            val tr = t0 until t0 + trainDays
            val te = t0 + trainDays until t0 + trainDays + testDays
            var best: Map<String, Double>? = null
            var bestStats: BacktestStats? = null
            for ((params, pos) in positionsByCombo) {
                val s = engine.run(frame, pos, scale, tr.first, tr.last + 1).stats
                if (s.tradesPerYear < minTradesPerYear) continue
                if (bestStats == null || s.sharpe > bestStats.sharpe ||
                    (s.sharpe == bestStats.sharpe && s.tradesPerYear < bestStats.tradesPerYear)
                ) {
                    best = params
                    bestStats = s
                }
            }
            val chosen = best ?: combos.first()
            val chosenPos = positionsByCombo.getValue(chosen)
            val trainStats = bestStats ?: engine.run(frame, chosenPos, scale, tr.first, tr.last + 1).stats
            val test = engine.run(frame, chosenPos, scale, te.first, te.last + 1)
            windows +=
                Window(dates[tr.first], dates[tr.last], dates[te.first], dates[te.last], chosen, trainStats, test.stats)
            oosDaily += test.daily
            picks += chosen
            t0 += testDays
        }
        val oosExposure = windows.map { it.testStats.exposure }.takeIf { it.isNotEmpty() }?.average() ?: 0.0
        val oosTrades = windows.map { it.testStats.tradesPerYear }.takeIf { it.isNotEmpty() }?.average() ?: 0.0
        val oos = Metrics.of(oosDaily.map { it.second }, oosExposure, oosTrades)
        // 벤치마크(1/N 단순 보유)는 전략과 같은 검정 구간을 창 단위로 잘라 이은다 — 첫 창 전 훈련 구간은 제외
        val benchmarkDaily = windows.flatMap { w ->
            engine.buyAndHold(
                frame,
                dates.indexOf(w.testStart),
                dates.indexOf(w.testEnd) + 1,
            ).daily
        }
        val benchmarkOos = Metrics.of(benchmarkDaily.map { it.second }, 1.0, 0.0)
        var fullBest = combos.first()
        var fullStats: BacktestStats? = null
        for ((params, pos) in positionsByCombo) {
            val s = engine.run(frame, pos, scale).stats
            if (s.tradesPerYear < minTradesPerYear) continue
            if (fullStats == null || s.sharpe > fullStats.sharpe) {
                fullBest = params
                fullStats = s
            }
        }
        val pickCounts = mutableMapOf<String, MutableMap<Double, Int>>()
        for (p in picks) {
            for ((k, v) in p) {
                pickCounts.getOrPut(k) { mutableMapOf() }[v] = (pickCounts[k]?.get(v) ?: 0) + 1
            }
        }
        return Summary(
            oos,
            benchmarkOos,
            fullBest,
            fullStats ?: Metrics.of(emptyList(), 0.0, 0.0),
            windows,
            pickCounts,
            oosDaily,
            benchmarkDaily,
        )
    }
}
