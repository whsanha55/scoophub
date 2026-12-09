package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle
import java.time.LocalDate

/**
 * 횡단 모멘텀 순위 — rebalance 간격마다 lookback 수익률 상위 top_n 종목을 보유(현금 포함, 합 ≤ 1).
 * 선택 옵션(기본은 모두 꺼짐): above_sma200(200일선 위 종목만 후보) · abs_mom(룩백 수익률 > 0 인 종목만 — 절대 모멘텀) ·
 * inv_vol(동일가중 대신 20일 실현변동성 역수 가중) · breadth_min(200일선 위 종목 비율이 이 값 미만이면 현금 — 시장 국면 필터).
 * 전략 객체는 공유되므로 실행 상태를 필드에 두지 않는다.
 */
class MomentumRankStrategy : Strategy {
    override val id = "momentum_rank"
    override val family = "momentum"
    override val description = "lookback 수익률 상위 N 종목, rebalance 일마다 재조정 (절대 모멘텀·변동성 가중·시장 국면 옵션)"
    override val crossSectional = true
    override val defaults =
        mapOf(
            "lookback" to 126.0,
            "top_n" to 10.0,
            "rebalance" to 21.0,
            "above_sma200" to 0.0,
            "abs_mom" to 0.0,
            "inv_vol" to 0.0,
            "breadth_min" to 0.0,
        )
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
        val score = HashMap<String, DoubleArray>(tickers.size)
        val eligible = HashMap<String, DoubleArray>(tickers.size)
        val invVol = HashMap<String, DoubleArray>(tickers.size)
        val aboveMa = HashMap<String, DoubleArray>(tickers.size)
        val maReady = HashMap<String, DoubleArray>(tickers.size)
        val lb = p(params, "lookback").toInt()
        val useSma = p(params, "above_sma200") > 0
        val useAbsMom = p(params, "abs_mom") > 0
        val useInvVol = p(params, "inv_vol") > 0
        for (t in tickers) {
            val byDate = universe.getValue(t).sortedBy { it.date }.associateBy { it.date }
            val c = DoubleArray(dates.size) { i -> byDate[dates[i]]?.close ?: Double.NaN }
            // 거래 안 한 날은 직전 종가로 이어서 수익률 계산(짧은 공백만)
            for (i in 1 until c.size) if (c[i].isNaN()) c[i] = c[i - 1]
            val ma = Indicators.sma(c, 200)
            score[t] = Indicators.lookbackReturn(c, lb)
            maReady[t] = DoubleArray(c.size) { i -> if (ma[i].isNaN()) 0.0 else 1.0 }
            aboveMa[t] = DoubleArray(c.size) { i -> if (ma[i].isNaN() || c[i].isNaN() || c[i] <= ma[i]) 0.0 else 1.0 }
            eligible[t] = if (useSma) aboveMa.getValue(t) else DoubleArray(c.size) { 1.0 }
            invVol[t] = if (useInvVol) Indicators.realizedVol(c, 20) else DoubleArray(c.size)
        }
        val topN = p(params, "top_n").toInt().coerceAtLeast(1)
        val rebalance = p(params, "rebalance").toInt().coerceAtLeast(1)
        val breadthMin = p(params, "breadth_min")
        val out = tickers.associateWith { DoubleArray(dates.size) }
        var current = emptyMap<String, Double>()
        for (t in dates.indices) {
            if (t % rebalance == 0) {
                current =
                    if (breadthMin > 0 && breadth(aboveMa, maReady, tickers, t) < breadthMin) {
                        emptyMap()
                    } else {
                        val picked =
                            tickers
                                .filter { s ->
                                    val sc = score.getValue(s)[t]
                                    !sc.isNaN() && eligible.getValue(s)[t] > 0 && (!useAbsMom || sc > 0)
                                }.sortedByDescending { score.getValue(it)[t] }
                                .take(topN)
                        if (useInvVol) {
                            // 변동성이 없거나 0 이면(상장 초반) 중립 가중치 1 로
                            val inv = picked.map { s ->
                                s to
                                    invVol.getValue(s)[t].let { v -> if (v.isNaN() || v <= 0) 1.0 else 1.0 / v }
                            }
                            val sum = inv.sumOf { it.second }
                            if (sum >
                                0
                            ) {
                                inv.associate { (s, w) -> s to w / sum }
                            } else {
                                picked.associateWith { 1.0 / topN }
                            }
                        } else {
                            picked.associateWith { 1.0 / topN }
                        }
                    }
            }
            for ((ticker, w) in current) out.getValue(ticker)[t] = w
        }
        return out
    }

    /** 200일선 위 종목 수 / 200일선이 있는 종목 수. 하나도 없으면 1 (필터가 작동하지 않게) */
    private fun breadth(
        aboveMa: Map<String, DoubleArray>,
        maReady: Map<String, DoubleArray>,
        tickers: List<String>,
        t: Int,
    ): Double {
        var have = 0
        var up = 0
        for (s in tickers) {
            if (maReady.getValue(s)[t] > 0) {
                have++
                if (aboveMa.getValue(s)[t] > 0) up++
            }
        }
        return if (have == 0) 1.0 else up.toDouble() / have
    }
}
