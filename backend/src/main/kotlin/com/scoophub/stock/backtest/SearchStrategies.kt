package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle

// ── 탐색용 전략 (주식 백테스트 코어 — "다양한 방법") ─────────────────────────────
// 기존 4가족(추세·평균회귀·변동성·모멘텀) 과 신호가 다른 두 가지. 둘 다 종목별 추세 계열.

private fun closesOf(c: List<Candle>): DoubleArray = c.map { it.close }.toDoubleArray()

/** EMA 교차: EMA(fast) > EMA(slow) 면 보유. fast ≥ slow 인 조합은 신호 0(연매매 0 이 되어 walk-forward 에서 탈락) */
class EmaCrossStrategy : PerTickerStrategy() {
    override val id = "ema_cross"
    override val family = "trend"
    override val description = "EMA(fast)가 EMA(slow) 위면 보유"
    override val defaults = mapOf("fast" to 20.0, "slow" to 100.0) + FILTER_DEFAULTS
    override val grid = mapOf("fast" to listOf(10.0, 20.0, 50.0), "slow" to listOf(50.0, 100.0, 200.0)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val fast = p(params, "fast").toInt()
        val slow = p(params, "slow").toInt()
        if (fast >= slow) return DoubleArray(c.size)
        val f = Indicators.ema(c, fast)
        val s = Indicators.ema(c, slow)
        return DoubleArray(c.size) { i -> if (!f[i].isNaN() && !s[i].isNaN() && f[i] > s[i]) 1.0 else 0.0 }
    }
}

/** 52주 신고가 근접: 종가 ≥ (1 − x) × 직전 n봉 최고가 면 보유 — 추세 강도가 강한 종목만 들고 있는 규칙 */
class HighProximityStrategy : PerTickerStrategy() {
    override val id = "high_proximity"
    override val family = "trend"
    override val description = "종가가 n봉 최고가의 (1 − x) 안에 있으면 보유"
    override val defaults = mapOf("n" to 252.0, "x" to 0.05) + FILTER_DEFAULTS
    override val grid = mapOf("n" to listOf(126.0, 252.0), "x" to listOf(0.02, 0.05, 0.1)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val hi = Indicators.priorMax(c, p(params, "n").toInt())
        val floor = 1.0 - p(params, "x")
        return DoubleArray(c.size) { i -> if (!hi[i].isNaN() && c[i] >= hi[i] * floor) 1.0 else 0.0 }
    }
}
