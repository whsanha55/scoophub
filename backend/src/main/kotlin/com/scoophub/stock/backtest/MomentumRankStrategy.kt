package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle
import java.time.LocalDate

/**
 * 횡단 모멘텀 순위 — rebalance 간격마다 lookback 수익률 상위 top_n 종목을 1/top_n 씩 보유(현금 포함, 합 ≤ 1).
 * above_sma200=1 이면 200일선 위 종목만 후보. 나스닥처럼 추세가 강한 시장의 클래식.
 */
class MomentumRankStrategy : Strategy {
    override val id = "momentum_rank"
    override val family = "momentum"
    override val description = "lookback 수익률 상위 N 종목 동일가중, rebalance 일마다 재조정"
    override val crossSectional = true
    override val defaults = mapOf("lookback" to 126.0, "top_n" to 10.0, "rebalance" to 21.0, "above_sma200" to 0.0)
    override val grid =
        mapOf(
            "lookback" to listOf(63.0, 126.0, 252.0),
            "top_n" to listOf(5.0, 10.0, 20.0),
            "rebalance" to listOf(21.0),
            "above_sma200" to listOf(0.0, 1.0),
        )

    override fun positions(
        universe: Map<String, List<Candle>>,
        dates: List<LocalDate>,
        params: Map<String, Double>,
    ): Map<String, DoubleArray> {
        val tickers = universe.keys.sorted()
        val closes = HashMap<String, DoubleArray>(tickers.size)
        val score = HashMap<String, DoubleArray>(tickers.size)
        val eligible = HashMap<String, DoubleArray>(tickers.size)
        val lb = p(params, "lookback").toInt()
        val useSma = p(params, "above_sma200") > 0
        for (t in tickers) {
            val candles = universe.getValue(t).sortedBy { it.date }
            val byDate = candles.associateBy { it.date }
            val c = DoubleArray(dates.size) { i -> byDate[dates[i]]?.close ?: Double.NaN }
            closes[t] = c
            // 거래 안 한 날은 직전 종가로 이어서 수익률 계산(짧은 공백만)
            for (i in 1 until c.size) if (c[i].isNaN()) c[i] = c[i - 1]
            val r = Indicators.lookbackReturn(c, lb)
            score[t] = r
            eligible[t] =
                if (useSma) {
                    val ma = Indicators.sma(c, 200)
                    DoubleArray(c.size) { i -> if (!ma[i].isNaN() && !c[i].isNaN() && c[i] > ma[i]) 1.0 else 0.0 }
                } else {
                    DoubleArray(c.size) { 1.0 }
                }
        }
        val topN = p(params, "top_n").toInt().coerceAtLeast(1)
        val rebalance = p(params, "rebalance").toInt().coerceAtLeast(1)
        val out = tickers.associateWith { DoubleArray(dates.size) }
        var current = emptyMap<String, Double>()
        for (t in dates.indices) {
            if (t % rebalance == 0) {
                current =
                    tickers
                        .filter { !score.getValue(it)[t].isNaN() && eligible.getValue(it)[t] > 0 }
                        .sortedByDescending { score.getValue(it)[t] }
                        .take(topN)
                        .associateWith { 1.0 / topN }
            }
            for ((ticker, w) in current) out.getValue(ticker)[t] = w
        }
        return out
    }
}
