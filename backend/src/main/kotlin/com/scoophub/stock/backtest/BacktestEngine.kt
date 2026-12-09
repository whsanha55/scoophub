package com.scoophub.stock.backtest

import com.scoophub.stock.BacktestStats
import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * 공용 시뮬레이터. t 종가로 정한 비중 w[t] 를 t+1 시가에 반영하고, t+1 시가→t+2 시가 수익을 t+1 의 손익으로 기록한다
 * (기존 StockBacktest 와 같은 관례 — 룩어헤드 없음). 왕복 비용은 비중 변화 |Δw| 마다 costPerSide.
 * 종목별 전략은 [scaleByTickerCount]=true 로 "각 종목 1/N" 정규화(총 비중 ≤ 1), 횡단 전략은 비중 그대로.
 */
class BacktestEngine(val costPerSide: Double = 0.001) {
    data class Result(
        val stats: BacktestStats,
        /** 날짜 → 그날 수익률 */
        val daily: List<Pair<LocalDate, Double>>,
        val turnoverPerYear: Double,
    )

    fun run(
        frame: Universe.Frame,
        positions: Map<String, DoubleArray>,
        scaleByTickerCount: Boolean,
        from: Int = 0,
        to: Int = frame.dates.size,
    ): Result {
        val tickers = positions.keys.sorted()
        val n = tickers.size
        if (n == 0 || to - from < 3) return Result(Metrics.of(emptyList(), 0.0, 0.0), emptyList(), 0.0)
        val scale = if (scaleByTickerCount) 1.0 / n else 1.0
        val dates = frame.dates
        val opens = HashMap<String, DoubleArray>(n)
        for (t in tickers) {
            val byDate = frame.universe[t]?.associateBy { it.date } ?: emptyMap()
            opens[t] = DoubleArray(dates.size) { i -> byDate[dates[i]]?.open ?: Double.NaN }
        }
        val daily = ArrayList<Pair<LocalDate, Double>>(to - from)
        var turnoverSum = 0.0
        var exposureSum = 0.0
        for (t in from until to - 2) {
            var pnl = 0.0
            var turnover = 0.0
            var exposure = 0.0
            for (tk in tickers) {
                val w = positions.getValue(tk)
                val wPrev = if (t > 0) w[t - 1] * scale else 0.0
                val wCur = w[t] * scale
                turnover += abs(wCur - wPrev)
                exposure += wCur
                val o1 = opens.getValue(tk)[t + 1]
                val o2 = opens.getValue(tk)[t + 2]
                if (!o1.isNaN() && !o2.isNaN() && o1 > 0) pnl += wCur * (o2 / o1 - 1)
            }
            turnoverSum += turnover
            exposureSum += exposure
            daily += dates[t + 1] to (pnl - turnover * costPerSide)
        }
        val years = daily.size / 252.0
        val turnoverPerYear = if (years > 0) turnoverSum / years else 0.0
        val exposure = if (daily.isNotEmpty()) exposureSum / daily.size else 0.0
        return Result(Metrics.of(daily.map { it.second }, exposure, turnoverPerYear / 2), daily, turnoverPerYear)
    }

    /** 단순 보유 벤치마크 — 모든 종목 1/N */
    fun buyAndHold(frame: Universe.Frame, from: Int = 0, to: Int = frame.dates.size): Result =
        run(frame, frame.universe.keys.associateWith { DoubleArray(frame.dates.size) { 1.0 } }, true, from, to)
}

/** 일별 수익률 → 지표 (StockBacktest.stats 와 같은 식) */
object Metrics {
    fun of(daily: List<Double>, exposure: Double, tradesPerYear: Double): BacktestStats {
        var equity = 1.0
        var peak = 1.0
        var maxDrawdown = 0.0
        for (r in daily) {
            equity *= 1 + r
            peak = maxOf(peak, equity)
            maxDrawdown = minOf(maxDrawdown, equity / peak - 1)
        }
        if (daily.isEmpty()) return BacktestStats(0.0, 0.0, 0.0, exposure, tradesPerYear)
        val years = daily.size / 252.0
        val mean = daily.average()
        val std = sqrt(daily.sumOf { (it - mean).pow(2) } / (daily.size - 1).coerceAtLeast(1))
        return BacktestStats(
            cagr = equity.pow(1 / years) - 1,
            maxDrawdown = maxDrawdown,
            sharpe = if (std > 0) mean / std * sqrt(252.0) else 0.0,
            exposure = exposure,
            tradesPerYear = tradesPerYear,
        )
    }

    fun equityCurve(daily: List<Pair<LocalDate, Double>>): List<Pair<LocalDate, Double>> {
        var nav = 1.0
        return daily.map { (d, r) ->
            nav *= 1 + r
            d to nav
        }
    }

    /** 에쿼티 곡선 → API/DB 용 [[yyyy-mm-dd, nav], …]. Pair 를 그대로 두면 {"first","second"} 객체로 직렬화된다 */
    fun equityRows(daily: List<Pair<LocalDate, Double>>): List<List<Any>> =
        equityCurve(daily).map { listOf<Any>(it.first.toString(), it.second) }
}
