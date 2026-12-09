package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import java.time.LocalDate

/** 합성 캔들로 지표·엔진·전략·walk-forward 의 수학을 확인한다(Spring 컨텍스트 없음). */
class BacktestEngineTest {
    private val start: LocalDate = LocalDate.parse("2024-01-01")

    private fun candles(ticker: String, closes: DoubleArray): List<Candle> = closes.indices.map { i ->
        Candle(ticker, "1D", start.plusDays(i.toLong()), closes[i], closes[i], closes[i], closes[i], 1.0)
    }

    private fun rising(n: Int, rate: Double = 0.01) = DoubleArray(n) { 100.0 * Math.pow(1 + rate, it.toDouble()) }

    @Test
    fun `지표 — SMA·RSI2·직전 최고·최저·ADX·OBV 방향`() {
        val c = doubleArrayOf(1.0, 2.0, 3.0, 4.0, 5.0, 6.0)
        val sma = Indicators.sma(c, 3)
        assertThat(sma[1].isNaN()).isTrue()
        assertThat(sma[2]).isEqualTo(2.0)
        assertThat(sma[5]).isEqualTo(5.0)

        // RSI(2): 마지막에 오른 봉 → 100 근처, 워밍업 NaN
        val rsi = Indicators.rsi(doubleArrayOf(10.0, 9.0, 8.0, 9.0, 10.0, 11.0), 2)
        assertThat(rsi[1].isNaN()).isTrue()
        assertThat(rsi[5]).isCloseTo(87.5, within(1e-9)) // Wilder 평활: 2일 연속 상승 → RS 7

        val hi = Indicators.priorMax(c, 3)
        assertThat(hi[2].isNaN()).isTrue()
        assertThat(hi[3]).isEqualTo(3.0) // 1,2,3 중 최고
        assertThat(hi[5]).isEqualTo(5.0)
        val lo = Indicators.priorMin(c, 3)
        assertThat(lo[3]).isEqualTo(1.0)

        val candles = candles("T", rising(80))
        val adx = Indicators.adx(candles, 14)
        assertThat(adx.size).isEqualTo(80)
        assertThat(adx.last().isNaN()).isFalse()
        assertThat(Indicators.obvRising(candles, 10).last()).isEqualTo(1.0)
    }

    @Test
    fun `엔진 — 비중 1 을 계속 들면 다음날 시가→다다음날 시가 수익과 같다, 비용 0`() {
        val frame = Universe.frame(mapOf("T" to candles("T", rising(40))))
        val pos = mapOf("T" to DoubleArray(40) { 1.0 })
        val r = BacktestEngine(costPerSide = 0.0).run(frame, pos, scaleByTickerCount = false)
        assertThat(r.daily).hasSize(38)
        r.daily.forEach { (_, v) -> assertThat(v).isCloseTo(0.01, within(1e-9)) }
        assertThat(r.stats.exposure).isCloseTo(1.0, within(1e-9))
    }

    @Test
    fun `엔진 — 비중을 바꾸는 날만 왕복 비용이 빠지고 종목별 전략은 1나누기N 으로 정규화한다`() {
        val frame = Universe.frame(mapOf("T" to candles("T", rising(40))))
        val pos = mapOf("T" to DoubleArray(40) { if (it >= 10) 1.0 else 0.0 }) // t=10 에 진입
        val r = BacktestEngine(costPerSide = 0.001).run(frame, pos, scaleByTickerCount = false)
        // 진입 전 0, 진입 다음날부터 1% − 진입일 비용 0.1%
        assertThat(r.daily[0].second).isEqualTo(0.0)
        val entryIdx = 10 // t=10 에 비중 1 → 그날 손익 = 1% − 진입 비용 0.1%
        assertThat(r.daily[entryIdx].second).isCloseTo(0.01 - 0.001, within(1e-12))
        assertThat(r.daily[entryIdx + 1].second).isCloseTo(0.01, within(1e-12))
        assertThat(r.turnoverPerYear).isGreaterThan(0.0)

        val scaled = BacktestEngine(costPerSide = 0.0).run(frame, pos, scaleByTickerCount = true)
        assertThat(scaled.stats.exposure).isCloseTo((40 - 10 - 2) / 38.0, within(1e-9))
    }

    @Test
    fun `전략 — RSI2 과매도 진입·회복 청산, 돈치안 신고가 돌파, 모멘텀 순위는 강한 종목을 고른다`() {
        // 30 횡보 → 5일 급락(RSI2 과매도) → 회복 → 신고가
        val p = DoubleArray(80) { i ->
            when {
                i < 30 -> 100.0
                i < 35 -> 100.0 - (i - 29) * 3.0
                i < 60 -> 85.0 + (i - 34) * 0.5
                else -> 97.5 + (i - 59) * 0.3
            }
        }
        val cs = candles("T", p)
        val rsiW = Rsi2RevertStrategy().weights(cs, Rsi2RevertStrategy().defaults)
        assertThat(rsiW[29]).isEqualTo(0.0)
        assertThat(rsiW[34]).isEqualTo(1.0) // RSI2 < 10 진입
        assertThat(rsiW[60]).isEqualTo(0.0) // RSI2 > 60 청산됨
        val don = DonchianBreakoutStrategy().weights(cs, mapOf("entry" to 20.0, "exit" to 10.0))
        assertThat(don[70]).isEqualTo(1.0) // 신고가 갱신 구간
        assertThat(don[10]).isEqualTo(0.0)

        val dates = (0 until 60).map { start.plusDays(it.toLong()) }
        val universe =
            mapOf(
                "UP" to candles("UP", rising(60, 0.02)),
                "FLAT" to candles("FLAT", DoubleArray(60) { 100.0 }),
            )
        val mom = MomentumRankStrategy().positions(
            universe,
            dates,
            mapOf(
                "lookback" to 5.0,
                "top_n" to 1.0,
                "rebalance" to 5.0,
                "above_sma200" to 0.0,
            ),
        )
        assertThat(mom.getValue("UP").last()).isCloseTo(1.0, within(1e-9))
        assertThat(mom.getValue("FLAT").last()).isEqualTo(0.0)
    }

    @Test
    fun `walk-forward — 창마다 학습 Sharpe 최고 파라미터를 고르고 OOS 일별을 잇는다`() {
        val frame = Universe.frame(mapOf("T" to candles("T", rising(600, 0.002))))
        val strategy = MaPriceStrategy()
        val combos = Strategies.combos(
            strategy,
            mapOf(
                "n" to listOf(5.0, 60.0),
                "adx_min" to listOf(0.0),
                "obv_up" to listOf(0.0),
                "above_sma200" to listOf(0.0),
            ),
        )
        assertThat(combos).hasSize(2)
        val wf = WalkForward(BacktestEngine(0.0), trainDays = 200, testDays = 100).run(frame, strategy, combos)
        assertThat(wf.windows).isNotEmpty
        wf.windows.forEach { assertThat(it.best["n"]).isIn(5.0, 60.0) }
        assertThat(wf.oosDaily).hasSize(wf.windows.size * 98)
        assertThat(wf.oos.cagr).isGreaterThan(0.0)
        assertThat(wf.benchmarkOos.cagr).isGreaterThan(0.0)
        assertThat(wf.pickCounts["n"]!!.values.sum()).isEqualTo(wf.windows.size)
    }

    @Test
    fun `에쿼티 행 직렬화 - Pair 가 아니라 date 와 nav 의 배열`() {
        val rows = Metrics.equityRows(listOf(start to 0.1, start.plusDays(1) to -0.05))
        assertThat(rows).hasSize(2)
        assertThat(rows[0][0]).isEqualTo(start.toString())
        assertThat(rows[0][1]).isEqualTo(1.1)
        assertThat(rows[1][1] as Double).isCloseTo(1.1 * 0.95, within(1e-12))
    }

    @Test
    fun `공통 캘린더 — 절반 이상 종목이 거래한 날만 남는다`() {
        val a = candles("A", DoubleArray(10) { 1.0 })
        val b = candles("B", DoubleArray(10) { 1.0 }).drop(5) // 뒤 5일만
        val frame = Universe.frame(mapOf("A" to a, "B" to b))
        assertThat(frame.dates).hasSize(5)
        assertThat(frame.dates.first()).isEqualTo(start.plusDays(5))
    }
}
