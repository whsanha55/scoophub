package com.scoophub.system.service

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
    private val service =
        CrawlHealthService(scheduleRepository, crawlLogRepository, scheduleService, notifyRouter, clock)
    private val message = slot<NotifyMessage>()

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

    private fun givenLogs(
        crawler: String,
        detail: String,
        exact: List<CrawlLogEntity>,
        all: List<CrawlLogEntity> = exact,
    ) {
        every {
            crawlLogRepository.findByCrawlerAndCrawlerDetailOrderByStartedAtDesc(crawler, detail, any())
        } returns exact
        every { crawlLogRepository.findByCrawlerOrderByStartedAtDesc(crawler, any()) } returns all
    }

    private fun captured(): String {
        verify(exactly = 1) { notifyRouter.dispatch("system", "crawl-health", any(), capture(message)) }
        return message.captured.text
    }

    @Test
    fun `마지막 로그가 주기 3배(최소 2시간)를 넘으면 돌지 않는 잡으로 알린다`() {
        every { scheduleRepository.findAll() } returns listOf(row("hotdeal_ppomppu", "hotdeal_ppomppu_crawler"))
        givenLogs(
            "hotdeal_ppomppu",
            "hotdeal_ppomppu_crawler",
            listOf(log("hotdeal_ppomppu", "", CrawlStatusEnum.SUCCESS, 180)),
        )

        val report = service.check()

        assertThat(report.stale).containsExactly("hotdeal_ppomppu/hotdeal_ppomppu_crawler")
        assertThat(report.alerted).isTrue
        assertThat(captured()).contains("돌지 않는 잡 1개", "hotdeal_ppomppu/hotdeal_ppomppu_crawler")
    }

    @Test
    fun `cron 잡은 26시간 기준이고 그 안에 로그가 있으면 조용하다`() {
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
        val errors = (1L..3L).map { log("weather", "forecast", CrawlStatusEnum.ERROR, it * 30) }
        givenLogs("weather", "weather_crawler", exact = emptyList(), all = errors)

        val report = service.check()

        assertThat(report.disabled).containsExactly("weather/weather_crawler")
        verify(exactly = 1) { scheduleService.update("weather", "weather_crawler", null, null, enabled = false) }
        assertThat(captured()).contains("연속 실패 3회로 비활성", "weather/weather_crawler")
    }

    @Test
    fun `연속 non-success(PARTIAL 포함) 는 경고만 하고 비활성하지 않는다`() {
        every { scheduleRepository.findAll() } returns listOf(row("weather", "weather_crawler", minutes = 30))
        val partials =
            listOf(
                log("weather", "forecast", CrawlStatusEnum.PARTIAL, 30),
                log("weather", "forecast", CrawlStatusEnum.ERROR, 60),
                log("weather", "forecast", CrawlStatusEnum.PARTIAL, 90),
            )
        givenLogs("weather", "weather_crawler", exact = emptyList(), all = partials)

        val report = service.check()

        assertThat(report.warned).containsExactly("weather/weather_crawler")
        assertThat(report.disabled).isEmpty()
        verify(exactly = 0) { scheduleService.update(any(), any(), any(), any(), any()) }
        assertThat(captured()).contains("연속 non-success")
    }

    @Test
    fun `정확히 일치하는 잡 로그가 있으면 크롤러 전체 로그로 판단하지 않는다`() {
        every { scheduleRepository.findAll() } returns listOf(row("stock", "stock_daily_sigma", type = "cron"))
        val exact = listOf(log("stock", "stock_daily_sigma", CrawlStatusEnum.SUCCESS, 600))
        val all = exact + (1L..3L).map { log("stock", "stock_sync", CrawlStatusEnum.ERROR, it * 60) }
        givenLogs("stock", "stock_daily_sigma", exact = exact, all = all)

        val report = service.check()

        assertThat(report.disabled).isEmpty()
        assertThat(report.warned).isEmpty()
    }

    @Test
    fun `로그가 한 번도 없는 잡과 비활성 잡은 건너뛴다`() {
        every { scheduleRepository.findAll() } returns
            listOf(
                row("system", "quiet_failure", type = "cron"),
                row("hotdeal_zod", "hotdeal_zod_crawler", enabled = false),
            )
        givenLogs("system", "quiet_failure", exact = emptyList(), all = emptyList())

        val report = service.check()

        assertThat(report.stale).isEmpty()
        assertThat(report.alerted).isFalse
        verify(exactly = 0) { crawlLogRepository.findByCrawlerOrderByStartedAtDesc("hotdeal_zod", any()) }
        verify(exactly = 0) { notifyRouter.dispatch(any(), any(), any(), any()) }
    }

    @Test
    fun `비활성화가 실패해도 나머지 점검과 알림은 계속한다`() {
        every { scheduleRepository.findAll() } returns listOf(row("weather", "weather_crawler", minutes = 30))
        val errors = (1L..3L).map { log("weather", "forecast", CrawlStatusEnum.ERROR, it * 30) }
        givenLogs("weather", "weather_crawler", exact = emptyList(), all = errors)
        every { scheduleService.update("weather", "weather_crawler", null, null, enabled = false) } throws
            IllegalStateException("boom")

        val report = service.check()

        assertThat(report.disabled).isEmpty()
        assertThat(report.alerted).isTrue
        assertThat(captured()).contains("연속 non-success", "weather/weather_crawler")
    }
}
