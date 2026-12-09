package com.scoophub.system.service

import com.scoophub.global.crawl.Crawler
import com.scoophub.global.crawl.entity.CrawlLogEntity
import com.scoophub.global.crawl.enums.CrawlStatusEnum
import com.scoophub.global.crawl.repository.CrawlLogRepository
import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.global.schedule.entity.CrawlScheduleEntity
import com.scoophub.global.schedule.repository.CrawlScheduleRepository
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class CrawlHealthServiceTest {
    private val now: Instant = Instant.parse("2026-12-08T22:00:00Z") // 12/09 07:00 KST
    private val clock = Clock.fixed(now, ZoneOffset.UTC)
    private val scheduleRepository = mockk<CrawlScheduleRepository>()
    private val crawlLogRepository = mockk<CrawlLogRepository>()
    private val scheduleService = mockk<SystemScheduleService>(relaxed = true)
    private val notifyRouter = mockk<NotifyRouter>(relaxed = true)
    private val crawlers =
        listOf(
            crawler("weather", "forecast"),
            crawler("hotdeal_ppomppu", ""),
        )
    private val service =
        CrawlHealthService(scheduleRepository, crawlLogRepository, crawlers, scheduleService, notifyRouter, clock)
    private val message = slot<NotifyMessage>()

    private fun crawler(name: String, detail: String): Crawler = mockk {
        every { this@mockk.name } returns name
        every { this@mockk.detail } returns detail
    }

    private fun row(
        crawler: String,
        jobId: String,
        type: String = "interval",
        minutes: Int? = 15,
        enabled: Boolean = true,
    ) = CrawlScheduleEntity(
        crawler = crawler,
        jobId = jobId,
        scheduleType = type,
        schedules = emptyList(),
        scheduleMinutes = minutes,
        enabled = enabled,
        description = "",
        updatedAt = now,
    )

    private fun log(crawler: String, detail: String, status: CrawlStatusEnum, minutesAgo: Long) = CrawlLogEntity(
        crawler = crawler,
        crawlerDetail = detail,
        status = status,
        itemsFetched = 10,
        itemsNew = 1,
        errorMessage = null,
        startedAt = now.minusSeconds(minutesAgo * 60),
        finishedAt = now,
    )

    private fun givenLogs(crawler: String, detail: String, logs: List<CrawlLogEntity>) {
        every {
            crawlLogRepository.findByCrawlerAndCrawlerDetailOrderByStartedAtDesc(crawler, detail, any())
        } returns logs
    }

    private fun captured(): String {
        verify(exactly = 1) { notifyRouter.dispatch("system", "crawl-health", any(), capture(message)) }
        return message.captured.text
    }

    @Test
    fun `크롤러 잡은 빈의 (name, detail) 로 로그를 찾고 주기 3배(최소 2시간)를 넘으면 돌지 않는 잡`() {
        every { scheduleRepository.findAll() } returns listOf(row("hotdeal_ppomppu", "hotdeal_ppomppu_crawler"))
        givenLogs("hotdeal_ppomppu", "", listOf(log("hotdeal_ppomppu", "", CrawlStatusEnum.SUCCESS, 180)))

        val report = service.check()

        assertThat(report.stale).containsExactly("hotdeal_ppomppu/hotdeal_ppomppu_crawler")
        assertThat(report.alerted).isTrue
        assertThat(captured()).contains("돌지 않는 잡 1개", "hotdeal_ppomppu/hotdeal_ppomppu_crawler")
        verify(exactly = 0) {
            crawlLogRepository.findByCrawlerAndCrawlerDetailOrderByStartedAtDesc(
                "hotdeal_ppomppu",
                "hotdeal_ppomppu_crawler",
                any(),
            )
        }
    }

    @Test
    fun `크롤러가 아닌 cron 잡은 (crawler, job_id) 그대로 찍고 26시간 안 로그면 조용하다`() {
        every { scheduleRepository.findAll() } returns
            listOf(row("stock", "stock_daily_sigma", type = "cron"))
        givenLogs(
            "stock",
            "stock_daily_sigma",
            listOf(
                log(
                    "stock",
                    "stock_daily_sigma",
                    CrawlStatusEnum.SUCCESS,
                    25 * 60,
                ),
            ),
        )

        val report = service.check()

        assertThat(report.stale).isEmpty()
        assertThat(report.alerted).isFalse
        verify(exactly = 0) { notifyRouter.dispatch(any(), any(), any(), any()) }
    }

    @Test
    fun `연속 3회 ERROR 면 자동 비활성하고 알린다`() {
        every { scheduleRepository.findAll() } returns listOf(row("weather", "weather_crawler", minutes = 30))
        givenLogs("weather", "forecast", (1L..3L).map { log("weather", "forecast", CrawlStatusEnum.ERROR, it * 30) })

        val report = service.check()

        assertThat(report.disabled).containsExactly("weather/weather_crawler")
        verify(exactly = 1) { scheduleService.update("weather", "weather_crawler", null, null, enabled = false) }
        assertThat(captured()).contains("연속 실패 3회로 비활성", "weather/weather_crawler")
    }

    @Test
    fun `연속 non-success(PARTIAL 포함) 는 경고만 하고 비활성하지 않는다`() {
        every { scheduleRepository.findAll() } returns listOf(row("weather", "weather_crawler", minutes = 30))
        givenLogs(
            "weather",
            "forecast",
            listOf(
                log("weather", "forecast", CrawlStatusEnum.PARTIAL, 30),
                log("weather", "forecast", CrawlStatusEnum.ERROR, 60),
                log("weather", "forecast", CrawlStatusEnum.PARTIAL, 90),
            ),
        )

        val report = service.check()

        assertThat(report.warned).containsExactly("weather/weather_crawler")
        assertThat(report.disabled).isEmpty()
        verify(exactly = 0) { scheduleService.update(any(), any(), any(), any(), any()) }
        assertThat(captured()).contains("연속 non-success")
    }

    @Test
    fun `로그 없는 잡은 같은 크롤러의 다른 잡 옛 로그로 오판하지 않는다 — 12월 9일 07시 오탐 회귀`() {
        every { scheduleRepository.findAll() } returns listOf(row("news", "news_retry_failed", type = "cron"))
        givenLogs("news", "news_retry_failed", emptyList())
        // news/rss 는 9월에 멈춘 다른 잡 — 크롤러 전체 로그로 넓히면 이걸 잡는다
        every { crawlLogRepository.findByCrawlerOrderByStartedAtDesc("news", any()) } returns
            listOf(log("news", "rss", CrawlStatusEnum.PARTIAL, 24 * 60 * 70))

        val report = service.check()

        assertThat(report.stale).isEmpty()
        assertThat(report.warned).isEmpty()
        assertThat(report.alerted).isFalse
        verify(exactly = 0) { crawlLogRepository.findByCrawlerOrderByStartedAtDesc(any(), any()) }
    }

    @Test
    fun `비활성 잡은 건너뛴다`() {
        every { scheduleRepository.findAll() } returns
            listOf(row("hotdeal_zod", "hotdeal_zod_crawler", enabled = false))

        val report = service.check()

        assertThat(report.alerted).isFalse
        verify(exactly = 0) {
            crawlLogRepository.findByCrawlerAndCrawlerDetailOrderByStartedAtDesc(any(), any(), any())
        }
    }

    @Test
    fun `비활성화가 실패해도 나머지 점검과 알림은 계속한다`() {
        every { scheduleRepository.findAll() } returns listOf(row("weather", "weather_crawler", minutes = 30))
        givenLogs("weather", "forecast", (1L..3L).map { log("weather", "forecast", CrawlStatusEnum.ERROR, it * 30) })
        every { scheduleService.update("weather", "weather_crawler", null, null, enabled = false) } throws
            IllegalStateException("boom")

        val report = service.check()

        assertThat(report.disabled).isEmpty()
        assertThat(report.alerted).isTrue
        assertThat(captured()).contains("연속 non-success", "weather/weather_crawler")
    }
}
