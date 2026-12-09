package com.scoophub.stock.backtest

import com.scoophub.stock.BacktestStats
import java.time.LocalDate

/**
 * 격자 일괄 평가 — 각 파라미터 조합을 **고정**하고 walk-forward 와 같은 검정 창에서만 점수를 낸다.
 * 창을 선택 구간(test 시작 < splitDate)과 최종 검증 구간(그 이상)으로 나눠 따로 집계하므로,
 * 탐색은 선택 구간만 보고 고른 뒤 최종 검증 구간을 한 번만 열어보는 중첩 설계가 가능하다.
 * 저장하지 않는 계산 전용(야간 탐색).
 */
class GridEvaluator(private val engine: BacktestEngine, val trainDays: Int = 756, val testDays: Int = 252) {
    data class ComboResult(
        val params: Map<String, Double>,
        val select: BacktestStats?,
        val holdout: BacktestStats?,
        val all: BacktestStats,
        /** 선택 구간 창들의 학습 Sharpe 평균 — 기대 성적(낙관)과의 격차용 */
        val trainAvgSharpe: Double?,
        val negSelect: Int,
        val negHoldout: Int,
        val negAll: Int,
    )

    data class Benchmark(val select: BacktestStats?, val holdout: BacktestStats?, val all: BacktestStats)

    data class Result(
        val strategyId: String,
        val tickers: Int,
        val windows: Int,
        val selectWindows: Int,
        val holdoutWindows: Int,
        val splitDate: LocalDate?,
        val benchmark: Benchmark,
        val combos: List<ComboResult>,
    )

    fun evaluate(
        frame: Universe.Frame,
        strategy: Strategy,
        combos: List<Map<String, Double>>,
        splitDate: LocalDate?,
    ): Result {
        val dates = frame.dates
        val scale = !strategy.crossSectional
        val windows = mutableListOf<IntRange>()
        var t0 = 0
        while (t0 + trainDays + testDays <= dates.size) {
            windows += (t0 + trainDays) until (t0 + trainDays + testDays)
            t0 += testDays
        }
        val isHoldout = windows.map { te -> splitDate != null && dates[te.first] >= splitDate }

        val selIdx = windows.indices.filter { !isHoldout[it] }
        val holdIdx = windows.indices.filter { isHoldout[it] }

        fun <T> at(idx: List<Int>, list: List<T>): List<T> = idx.map { list[it] }

        /** 창별 일별을 이어 지표를 낸다. 반환: (지표, 음수 창 수). 창이 없으면 null */
        fun aggregate(
            parts: List<List<Pair<LocalDate, Double>>>,
            exposures: List<Double> = listOf(1.0),
            trades: List<Double> = listOf(0.0),
        ): Pair<BacktestStats?, Int> {
            val daily = parts.flatten()
            if (daily.isEmpty()) return null to 0
            val neg = parts.count { w -> w.isNotEmpty() && Metrics.of(w.map { it.second }, 0.0, 0.0).sharpe < 0 }
            return Metrics.of(daily.map { it.second }, exposures.average(), trades.average()) to neg
        }

        // 벤치마크(1/N 단순 보유)는 창마다 한 번
        val benchDaily = windows.map { te -> engine.buyAndHold(frame, te.first, te.last + 1).daily }
        val benchmark =
            Benchmark(
                select = aggregate(at(selIdx, benchDaily)).first,
                holdout = aggregate(at(holdIdx, benchDaily)).first,
                all = Metrics.of(benchDaily.flatten().map { it.second }, 1.0, 0.0),
            )

        val results =
            combos.map { params ->
                val pos = strategy.positions(frame.universe, dates, params)
                // 검정 창(고정 파라미터)과 학습 구간의 성적 — 학습 쪽은 "기대 성적"이라 낙관적이다
                val testDaily = windows.map { te -> engine.run(frame, pos, scale, te.first, te.last + 1) }
                val trainSharpe =
                    windows.map { te ->
                        val tr = (te.first - trainDays) until te.first
                        engine.run(frame, pos, scale, tr.first, tr.last + 1).stats.sharpe
                    }
                fun segment(idx: List<Int>): Pair<BacktestStats?, Int> {
                    val (stats, neg) = aggregate(at(idx, testDaily.map { it.daily }))
                    return stats
                        ?.copy(
                            exposure = at(idx, testDaily).map { it.stats.exposure }.average(),
                            tradesPerYear = at(idx, testDaily).map { it.stats.tradesPerYear }.average(),
                        ) to neg
                }
                val (sel, negSel) = segment(selIdx)
                val (hold, negHold) = segment(holdIdx)
                val (all, negAll) = segment(windows.indices.toList())
                ComboResult(
                    params = params,
                    select = sel,
                    holdout = hold,
                    all = all ?: Metrics.of(emptyList(), 0.0, 0.0),
                    trainAvgSharpe = at(selIdx, trainSharpe).takeIf { it.isNotEmpty() }?.average(),
                    negSelect = negSel,
                    negHoldout = negHold,
                    negAll = negAll,
                )
            }
        return Result(
            strategyId = strategy.id,
            tickers = frame.universe.size,
            windows = windows.size,
            selectWindows = windows.size - isHoldout.count { it },
            holdoutWindows = isHoldout.count { it },
            splitDate = splitDate,
            benchmark = benchmark,
            combos = results,
        )
    }
}
