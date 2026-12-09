package com.scoophub.stock.service

import com.scoophub.stock.entity.StockCandleEntity
import com.scoophub.stock.entity.StockWatchlistEntity
import com.scoophub.stock.repository.StockCandleRepository
import com.scoophub.stock.repository.StockWatchlistRepository
import io.mockk.every
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** 합성 일봉으로 교차 이벤트 검출·20일 적중률·weak 판정을 확인한다(리포지토리만 목킹). */
class StockSignalHitRateServiceTest {
    private val today: LocalDate = LocalDate.parse("2026-12-09")
    private val clock = Clock.fixed(today.atStartOfDay(ZoneOffset.UTC).toInstant(), ZoneOffset.UTC)
    private val watchlistRepository = mockk<StockWatchlistRepository>()
    private val candleRepository = mockk<StockCandleRepository>()
    private val service = StockSignalHitRateService(watchlistRepository, candleRepository, clock)

    /** i번째 캔들 = today-(n-1-i), 종가 = closes[i] */
    private fun givenCandles(closes: DoubleArray) {
        every { watchlistRepository.findByIsActiveOrderByAddedAt() } returns
            listOf(StockWatchlistEntity(ticker = "TEST", addedAt = Instant.EPOCH))
        every {
            candleRepository.findByTickerAndIntervalAndDateGreaterThanEqualOrderByDate("TEST", "1D", any())
        } returns
            closes.indices.map { i ->
                val p = closes[i]
                StockCandleEntity("TEST", "1D", today.minusDays((closes.size - 1 - i).toLong()), p, p, p, p)
            }
    }

    @Test
    fun `V자 행보 — 골든 1회·데드 1회가 각각 방향대로 가면 적중 100%, 약하지 않다`() {
        // 0..199 횡보 100 → 200..299 +1/일 상승 → 300..399 -1/일 하락
        val closes = DoubleArray(400) { i ->
            when {
                i < 200 -> 100.0
                i < 300 -> 100.0 + (i - 200)
                else -> 200.0 - (i - 300)
            }
        }
        givenCandles(closes)

        val hit = service.compute()

        assertThat(hit.tickers).isEqualTo(1)
        assertThat(hit.golden.n).isEqualTo(1)
        assertThat(hit.golden.n20).isEqualTo(1)
        assertThat(hit.golden.hit20).isCloseTo(100.0, within(1e-9))
        assertThat(hit.golden.avg20).isGreaterThan(0.0)
        assertThat(hit.golden.weak).isFalse
        assertThat(hit.dead.n).isEqualTo(1)
        assertThat(hit.dead.hit20).isCloseTo(100.0, within(1e-9))
        assertThat(hit.dead.avg20).isLessThan(0.0)
        assertThat(hit.dead.weak).isFalse
    }

    @Test
    fun `골든크로스 직후 반전해 20일 뒤 하락하면 적중 0% — weak 신호`() {
        // 0..199 횡보 → 200..209 +1/일(101→110) → 210..299 -1/일 반전
        val closes = DoubleArray(300) { i ->
            when {
                i < 200 -> 100.0
                i < 210 -> 100.0 + (i - 200 + 1)
                else -> 110.0 - (i - 210)
            }
        }
        givenCandles(closes)

        val hit = service.compute()

        assertThat(hit.golden.n).isEqualTo(1)
        assertThat(hit.golden.hit20).isCloseTo(0.0, within(1e-9))
        assertThat(hit.golden.avg20).isLessThan(0.0)
        assertThat(hit.golden.weak).isTrue
    }

    @Test
    fun `창 밖(1년 전) 교차는 세지 않고 캔들이 SMA200 보다 짧으면 종목에서 제외한다`() {
        // 교차가 400일 전에만 나는 행보 — 1년 창(365일) 밖
        val closes = DoubleArray(600) { i -> if (i < 200) 100.0 else 100.0 + (i - 200) * 0.5 }
        givenCandles(closes)

        val hit = service.compute(days = 365)

        assertThat(hit.golden.n).isEqualTo(0)
        assertThat(hit.golden.hit20).isNull()

        every {
            candleRepository.findByTickerAndIntervalAndDateGreaterThanEqualOrderByDate("TEST", "1D", any())
        } returns
            (0 until 150).map { i ->
                StockCandleEntity("TEST", "1D", today.minusDays((149 - i).toLong()), 1.0, 1.0, 1.0, 1.0)
            }
        assertThat(service.compute().tickers).isEqualTo(0)
    }
}
