package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.max

/** 백테스트용 시계열 지표 — 입력과 같은 길이, 워밍업 구간은 NaN. StockTechnical 은 마지막 봉의 스칼라만 줘서 별도 구현. */
object Indicators {
    fun sma(x: DoubleArray, n: Int): DoubleArray {
        val out = DoubleArray(x.size) { Double.NaN }
        var sum = 0.0
        for (i in x.indices) {
            sum += x[i]
            if (i >= n) sum -= x[i - n]
            if (i >= n - 1) out[i] = sum / n
        }
        return out
    }

    fun rollingStd(x: DoubleArray, n: Int): DoubleArray {
        val out = DoubleArray(x.size) { Double.NaN }
        for (i in n - 1 until x.size) {
            val mean = (i - n + 1..i).sumOf { x[it] } / n
            out[i] = kotlin.math.sqrt((i - n + 1..i).sumOf { (x[it] - mean) * (x[it] - mean) } / n)
        }
        return out
    }

    /** Wilder RSI 시계열 (StockTechnical.rsi 와 같은 평활) */
    fun rsi(closes: DoubleArray, n: Int): DoubleArray {
        val out = DoubleArray(closes.size) { Double.NaN }
        if (closes.size <= n) return out
        var avgGain = 0.0
        var avgLoss = 0.0
        for (i in 1..n) {
            val d = closes[i] - closes[i - 1]
            if (d > 0) avgGain += d else avgLoss -= d
        }
        avgGain /= n
        avgLoss /= n
        out[n] = rs(avgGain, avgLoss)
        for (i in n + 1 until closes.size) {
            val d = closes[i] - closes[i - 1]
            avgGain = (avgGain * (n - 1) + max(d, 0.0)) / n
            avgLoss = (avgLoss * (n - 1) + max(-d, 0.0)) / n
            out[i] = rs(avgGain, avgLoss)
        }
        return out
    }

    private fun rs(gain: Double, loss: Double): Double = if (loss == 0.0) 100.0 else 100.0 - 100.0 / (1.0 + gain / loss)

    /** 직전 n봉(오늘 제외) 최고 종가 — 돈치안 돌파용 */
    fun priorMax(x: DoubleArray, n: Int): DoubleArray = priorExtreme(x, n) { a, b -> max(a, b) }

    fun priorMin(x: DoubleArray, n: Int): DoubleArray = priorExtreme(x, n) { a, b -> kotlin.math.min(a, b) }

    private inline fun priorExtreme(x: DoubleArray, n: Int, op: (Double, Double) -> Double): DoubleArray {
        val out = DoubleArray(x.size) { Double.NaN }
        for (i in n until x.size) {
            var v = x[i - n]
            for (j in i - n + 1 until i) v = op(v, x[j])
            out[i] = v
        }
        return out
    }

    /** Wilder ADX(14 기본) 시계열 — 값이 없으면 NaN */
    fun adx(candles: List<Candle>, n: Int = 14): DoubleArray {
        val size = candles.size
        val out = DoubleArray(size) { Double.NaN }
        if (size < 2 * n + 1) return out
        val tr = DoubleArray(size)
        val plusDm = DoubleArray(size)
        val minusDm = DoubleArray(size)
        for (i in 1 until size) {
            val c = candles[i]
            val p = candles[i - 1]
            tr[i] = max(c.high - c.low, max(abs(c.high - p.close), abs(c.low - p.close)))
            val up = c.high - p.high
            val down = p.low - c.low
            plusDm[i] = if (up > down && up > 0) up else 0.0
            minusDm[i] = if (down > up && down > 0) down else 0.0
        }
        var atr = (1..n).sumOf { tr[it] } / n
        var sp = (1..n).sumOf { plusDm[it] } / n
        var sm = (1..n).sumOf { minusDm[it] } / n
        val dx = DoubleArray(size)
        for (i in n + 1 until size) {
            atr = (atr * (n - 1) + tr[i]) / n
            sp = (sp * (n - 1) + plusDm[i]) / n
            sm = (sm * (n - 1) + minusDm[i]) / n
            val safe = if (atr != 0.0) atr else 1e-10
            val plusDi = sp / safe * 100
            val minusDi = sm / safe * 100
            val diSum = plusDi + minusDi
            dx[i] = if (diSum != 0.0) abs(plusDi - minusDi) / diSum * 100 else 0.0
        }
        var adx = (n + 1..2 * n).sumOf { dx[it] } / n
        out[2 * n] = adx
        for (i in 2 * n + 1 until size) {
            adx = (adx * (n - 1) + dx[i]) / n
            out[i] = adx
        }
        return out
    }

    /** OBV 가 lookback 전보다 높으면 1, 아니면 0 (OBV 자체는 종목마다 스케일이 달라 방향만 쓴다) */
    fun obvRising(candles: List<Candle>, lookback: Int = 10): DoubleArray {
        val out = DoubleArray(candles.size)
        if (candles.size <= lookback) return out
        val obv = DoubleArray(candles.size)
        for (i in 1 until candles.size) {
            val d = candles[i].close - candles[i - 1].close
            obv[i] = obv[i - 1] + if (d > 0) {
                candles[i].volume
            } else if (d < 0) {
                -candles[i].volume
            } else {
                0.0
            }
        }
        for (i in lookback until candles.size) out[i] = if (obv[i] > obv[i - lookback]) 1.0 else 0.0
        return out
    }

    /** EMA 시계열 — 0 번 봉을 종자로 하고 n봉 미만 워밍업은 NaN */
    fun ema(x: DoubleArray, n: Int): DoubleArray {
        val out = DoubleArray(x.size) { Double.NaN }
        if (x.isEmpty()) return out
        val alpha = 2.0 / (n + 1)
        var e = x[0]
        for (i in x.indices) {
            e = if (i == 0) x[0] else alpha * x[i] + (1 - alpha) * e
            if (i >= n - 1) out[i] = e
        }
        return out
    }

    /** n봉 로그수익률 표준편차를 연율화(√252) 한 실현변동성 — 워밍업 NaN. 변동성 조준 오버레이용 */
    fun realizedVol(x: DoubleArray, n: Int): DoubleArray {
        val out = DoubleArray(x.size) { Double.NaN }
        if (x.size <= n) return out
        val r = DoubleArray(x.size) { i -> if (i == 0) 0.0 else ln(x[i] / x[i - 1]) }
        for (i in n until x.size) {
            val mean = (i - n + 1..i).sumOf { r[it] } / n
            out[i] =
                kotlin.math.sqrt((i - n + 1..i).sumOf { (r[it] - mean) * (r[it] - mean) } / n) * kotlin.math.sqrt(252.0)
        }
        return out
    }

    /** lookback 전 대비 수익률 */
    fun lookbackReturn(x: DoubleArray, n: Int): DoubleArray {
        val out = DoubleArray(x.size) { Double.NaN }
        for (i in n until x.size) out[i] = x[i] / x[i - n] - 1
        return out
    }
}
