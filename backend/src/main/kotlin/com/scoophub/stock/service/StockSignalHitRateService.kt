package com.scoophub.stock.service

import com.scoophub.stock.StockTrend
import com.scoophub.stock.TrendStateEnum
import com.scoophub.stock.repository.StockCandleRepository
import com.scoophub.stock.repository.StockWatchlistRepository
import com.scoophub.stock.vo.Candle
import org.springframework.stereotype.Service
import java.time.Clock
import java.time.LocalDate
import java.time.ZoneId

/**
 * 신호 적중률 — 골든/데드크로스(50/200일선)가 난 뒤 5·10·20 거래일 뒤 수익률을 관심종목 전체 일봉 이력으로 집계한다.
 * 매번 다시 계산한다(테이블 없음 — 창 365일 + SMA200 워밍업 200일만 읽어 1초 안팎). 적중 = 방향 일치(골든은 상승, 데드는 하락).
 * hit20 이 [WEAK_THRESHOLD]% 미만이면 weak — 리포트가 그 신호를 "약한 신호"로 표시한다(자가발전 #7).
 * σ 밴드 돌파는 상태 이력이 없어(주간 σ 를 그때그때 옵션 데이터로 계산) 다루지 않는다.
 */
@Service
class StockSignalHitRateService(
    private val watchlistRepository: StockWatchlistRepository,
    private val candleRepository: StockCandleRepository,
    private val clock: Clock,
) {
    data class SignalStat(
        /** 창 안의 신호 수 */
        val n: Int,
        /** 20일 뒤까지 데이터가 있는 신호 수 (hit20·avg20 의 분모) */
        val n20: Int,
        val hit5: Double?,
        val hit10: Double?,
        val hit20: Double?,
        val avg20: Double?,
        val weak: Boolean,
    )

    data class HitRate(val windowDays: Int, val tickers: Int, val golden: SignalStat, val dead: SignalStat) {
        fun stat(trend: TrendStateEnum): SignalStat? = when (trend) {
            TrendStateEnum.GOLDEN -> golden
            TrendStateEnum.DEAD -> dead
            TrendStateEnum.UNKNOWN -> null
        }
    }

    fun compute(days: Int = DEFAULT_DAYS): HitRate {
        val window = days.coerceIn(30, 3650)
        val today = LocalDate.ofInstant(clock.instant(), SEOUL)
        val since = today.minusDays(window.toLong())
        val warmupFrom = since.minusDays(StockTrend.SLOW_PERIOD.toLong() + 10)
        val returns = mutableMapOf<TrendStateEnum, MutableList<DoubleArray>>()
        var tickers = 0
        for (item in watchlistRepository.findByIsActiveOrderByAddedAt()) {
            val candles =
                candleRepository
                    .findByTickerAndIntervalAndDateGreaterThanEqualOrderByDate(item.ticker, "1D", warmupFrom)
                    .map { Candle(it.ticker, it.interval, it.date, it.open, it.high, it.low, it.close, it.volume) }
            if (candles.size <= StockTrend.SLOW_PERIOD) {
                continue
            }
            tickers++
            val states = StockTrend.states(candles)
            for (i in 1 until candles.size) {
                val prev = states[i - 1]
                val cur = states[i]
                // 진짜 교차만: 앞 상태가 UNKNOWN(SMA200 워밍업 끝)인 첫 판정은 교차가 아니다
                if (prev == TrendStateEnum.UNKNOWN || cur == TrendStateEnum.UNKNOWN || cur == prev ||
                    candles[i].date < since
                ) {
                    continue
                }
                returns.getOrPut(cur) { mutableListOf() } +=
                    doubleArrayOf(ret(candles, i, 5), ret(candles, i, 10), ret(candles, i, 20))
            }
        }
        return HitRate(
            window,
            tickers,
            stat(returns[TrendStateEnum.GOLDEN], bullish = true),
            stat(returns[TrendStateEnum.DEAD], bullish = false),
        )
    }

    private fun ret(candles: List<Candle>, i: Int, n: Int): Double =
        candles.getOrNull(i + n)?.let { it.close / candles[i].close - 1 } ?: Double.NaN

    private fun stat(list: List<DoubleArray>?, bullish: Boolean): SignalStat {
        if (list.isNullOrEmpty()) {
            return SignalStat(0, 0, null, null, null, null, false)
        }
        fun col(k: Int): List<Double> = list.map { it[k] }.filter { !it.isNaN() }
        fun hit(v: List<Double>): Double? = v.takeIf { it.isNotEmpty() }?.let { xs ->
            xs.count {
                if (bullish) {
                    it > 0
                } else {
                    it <
                        0
                }
            }.toDouble() /
                xs.size *
                100
        }
        fun avg(v: List<Double>): Double? = v.takeIf { it.isNotEmpty() }?.average()?.times(100)
        val c5 = col(0)
        val c10 = col(1)
        val c20 = col(2)
        val h20 = hit(c20)
        return SignalStat(
            n = list.size,
            n20 = c20.size,
            hit5 = hit(c5),
            hit10 = hit(c10),
            hit20 = h20,
            avg20 = avg(c20),
            weak = h20 != null && h20 < WEAK_THRESHOLD,
        )
    }

    companion object {
        const val DEFAULT_DAYS = 365
        const val WEAK_THRESHOLD = 45.0
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
