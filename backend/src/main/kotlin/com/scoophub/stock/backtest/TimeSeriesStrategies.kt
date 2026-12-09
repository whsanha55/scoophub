package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle

// ── 종목별 전략 6종 (1차 4가족) ────────────────────────────────────────────────
// 추세: golden_cross · ma_price · donchian / 평균회귀: rsi2_revert · bollinger_lower / 변동성: vol_band_breakout
// 각 weights() 는 종목당 한 번 호출되므로 지표 시계열을 전부 미리 계산해도 된다.

private fun closesOf(c: List<Candle>): DoubleArray = c.map { it.close }.toDoubleArray()

/** 진입·청산 상태기계: enter[i] 참 → 1, exit[i] 참(진입 상태에서) → 0. 둘 다 아니면 직전 유지 */
private fun stateSeries(size: Int, enter: DoubleArray, exit: DoubleArray): DoubleArray {
    val out = DoubleArray(size)
    var inPos = false
    for (i in 0 until size) {
        if (!inPos && enter[i] > 0) {
            inPos = true
        } else if (inPos && exit[i] > 0) {
            inPos = false
        }
        out[i] = if (inPos) 1.0 else 0.0
    }
    return out
}

/** 골든/데드크로스: fast SMA > slow SMA 면 보유 (기존 StockBacktest 와 같은 규칙) */
class GoldenCrossStrategy : PerTickerStrategy() {
    override val id = "golden_cross"
    override val family = "trend"
    override val description = "SMA(fast)가 SMA(slow) 위면 보유"
    override val defaults = mapOf("fast" to 50.0, "slow" to 200.0) + FILTER_DEFAULTS
    override val grid = mapOf("fast" to listOf(50.0, 100.0), "slow" to listOf(200.0)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val fast = Indicators.sma(c, p(params, "fast").toInt())
        val slow = Indicators.sma(c, p(params, "slow").toInt())
        return DoubleArray(c.size) { i -> if (!fast[i].isNaN() && !slow[i].isNaN() && fast[i] > slow[i]) 1.0 else 0.0 }
    }
}

/** 종가 > SMA(n) 이면 보유 */
class MaPriceStrategy : PerTickerStrategy() {
    override val id = "ma_price"
    override val family = "trend"
    override val description = "종가가 SMA(n) 위면 보유"
    override val defaults = mapOf("n" to 50.0) + FILTER_DEFAULTS
    override val grid = mapOf("n" to listOf(50.0, 100.0, 200.0)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val ma = Indicators.sma(c, p(params, "n").toInt())
        return DoubleArray(c.size) { i -> if (!ma[i].isNaN() && c[i] > ma[i]) 1.0 else 0.0 }
    }
}

/** 돈치안 돌파(터틀식): 종가 ≥ 직전 entry봉 최고가면 진입, 종가 ≤ 직전 exit봉 최저가면 청산 */
class DonchianBreakoutStrategy : PerTickerStrategy() {
    override val id = "donchian_breakout"
    override val family = "trend"
    override val description = "직전 N봉 최고가 돌파 진입 · 직전 M봉 최저가 이탈 청산"
    override val defaults = mapOf("entry" to 252.0, "exit" to 126.0) + FILTER_DEFAULTS
    override val grid = mapOf("entry" to listOf(120.0, 252.0), "exit" to listOf(60.0, 126.0)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val hi = Indicators.priorMax(c, p(params, "entry").toInt())
        val lo = Indicators.priorMin(c, p(params, "exit").toInt())
        val enter = DoubleArray(c.size) { i -> if (!hi[i].isNaN() && c[i] >= hi[i]) 1.0 else 0.0 }
        val exit = DoubleArray(c.size) { i -> if (!lo[i].isNaN() && c[i] <= lo[i]) 1.0 else 0.0 }
        return stateSeries(c.size, enter, exit)
    }
}

/** RSI(2) 평균회귀: RSI < buy 진입, RSI > sell 청산 — 강한 추세종목의 눌림매수 클래식 */
class Rsi2RevertStrategy : PerTickerStrategy() {
    override val id = "rsi2_revert"
    override val family = "mean_revert"
    override val description = "RSI(2) < buy 에서 진입, RSI > sell 에서 청산"
    override val defaults = mapOf("n" to 2.0, "buy" to 10.0, "sell" to 60.0) + FILTER_DEFAULTS
    override val grid = mapOf("buy" to listOf(5.0, 10.0, 15.0), "sell" to listOf(50.0, 60.0, 75.0)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val rsi = Indicators.rsi(c, p(params, "n").toInt())
        val enter = DoubleArray(c.size) { i -> if (!rsi[i].isNaN() && rsi[i] < p(params, "buy")) 1.0 else 0.0 }
        val exit = DoubleArray(c.size) { i -> if (!rsi[i].isNaN() && rsi[i] > p(params, "sell")) 1.0 else 0.0 }
        return stateSeries(c.size, enter, exit)
    }
}

/** 볼린저 하단: 종가 < SMA(n) − k·σ 진입, 종가 ≥ SMA(n) 청산 */
class BollingerLowerStrategy : PerTickerStrategy() {
    override val id = "bollinger_lower"
    override val family = "mean_revert"
    override val description = "볼린저 하단(n, k) 아래 진입, 중심선 도달 청산"
    override val defaults = mapOf("n" to 20.0, "k" to 2.0) + FILTER_DEFAULTS
    override val grid = mapOf("n" to listOf(20.0), "k" to listOf(1.5, 2.0, 2.5)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val n = p(params, "n").toInt()
        val ma = Indicators.sma(c, n)
        val sd = Indicators.rollingStd(c, n)
        val k = p(params, "k")
        val enter = DoubleArray(c.size) { i -> if (!sd[i].isNaN() && c[i] < ma[i] - k * sd[i]) 1.0 else 0.0 }
        val exit = DoubleArray(c.size) { i -> if (!ma[i].isNaN() && c[i] >= ma[i]) 1.0 else 0.0 }
        return stateSeries(c.size, enter, exit)
    }
}

/** 변동성 밴드 돌파(HV 대리): 종가가 SMA(n) + k·σ 위로 → 진입, SMA(n) 아래 → 청산. 옵션 σ 자료가 쌓이면 σ 공급자만 교체 */
class VolBandBreakoutStrategy : PerTickerStrategy() {
    override val id = "vol_band_breakout"
    override val family = "volatility"
    override val description = "SMA(n)+k·σ 상단 돌파 진입, SMA(n) 이탈 청산 (HV20 — 옵션 σ 대리)"
    override val defaults = mapOf("n" to 20.0, "k" to 1.0) + FILTER_DEFAULTS
    override val grid = mapOf("k" to listOf(0.5, 1.0, 1.5, 2.0)) + FILTER_GRID

    override fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray {
        val c = closesOf(candles)
        val n = p(params, "n").toInt()
        val ma = Indicators.sma(c, n)
        val sd = Indicators.rollingStd(c, n)
        val k = p(params, "k")
        val enter = DoubleArray(c.size) { i -> if (!sd[i].isNaN() && c[i] > ma[i] + k * sd[i]) 1.0 else 0.0 }
        val exit = DoubleArray(c.size) { i -> if (!ma[i].isNaN() && c[i] < ma[i]) 1.0 else 0.0 }
        return stateSeries(c.size, enter, exit)
    }
}
