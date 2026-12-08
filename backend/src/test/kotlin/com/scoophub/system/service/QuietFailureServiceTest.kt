package com.scoophub.system.service

import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.global.notify.entity.NotifyRouteEntity
import com.scoophub.global.notify.repository.NotifyRouteRepository
import com.scoophub.system.repository.SelfDiagnosisQueryRepository
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class QuietFailureServiceTest {
    private val now: Instant = Instant.parse("2026-12-08T00:00:00Z") // 12/08 09:00 KST
    private val clock = Clock.fixed(now, ZoneOffset.UTC)
    private val repository = mockk<SelfDiagnosisQueryRepository>()
    private val routeRepository = mockk<NotifyRouteRepository>()
    private val notifyRouter = mockk<NotifyRouter>(relaxed = true)
    private val service = QuietFailureService(repository, routeRepository, notifyRouter, clock)
    private val message = slot<NotifyMessage>()

    private fun route(id: Long, category: String) = NotifyRouteEntity(
        id = id,
        category = category,
        purpose = "",
        channel = "discord",
        chatId = "1",
        topicId = null,
        topicName = "",
        enabled = true,
        createdAt = now,
        updatedAt = now,
    )

    /** 아무 이상 없는 기본 상태 — route 목록만 주입 */
    private fun givenHealthy(routes: List<NotifyRouteEntity>) {
        every { repository.hotdealFeedStats(any()) } returns SelfDiagnosisQueryRepository.FeedStats(40, 6.2)
        every { repository.newsStatusCounts(any()) } returns mapOf("skipped" to 900L, "pushed" to 2L, "failed" to 1L)
        every { repository.countNotifyFailures(any()) } returns 0L
        every { repository.countRouteSuccess(any(), any()) } returns 3L
        every { routeRepository.findAll() } returns routes
    }

    private fun captured(): String {
        verify(exactly = 1) { notifyRouter.dispatch("system", "quiet-failure", any(), capture(message)) }
        return message.captured.text
    }

    @Test
    fun `이상 없으면 아무것도 보내지 않는다`() {
        givenHealthy(listOf(route(1, "news"), route(3, "stock")))

        val report = service.check()

        assertThat(report.findings).isEmpty()
        assertThat(report.alerted).isFalse
        verify(exactly = 0) { notifyRouter.dispatch(any(), any(), any(), any()) }
    }

    @Test
    fun `핫딜은 수집되는데 최고점이 임계 미달이면 알린다 — 2026-12 실제 상태`() {
        givenHealthy(emptyList())
        every { repository.hotdealFeedStats(any()) } returns SelfDiagnosisQueryRepository.FeedStats(38, 2.0)

        val report = service.check()

        assertThat(report.findings).hasSize(1)
        assertThat(captured()).contains("핫딜 알림 0건", "38건", "2.0", "5.0")
    }

    @Test
    fun `핫딜 수집이 5건 미만이면 판단하지 않는다`() {
        givenHealthy(emptyList())
        every { repository.hotdealFeedStats(any()) } returns SelfDiagnosisQueryRepository.FeedStats(3, 0.0)

        val report = service.check()

        assertThat(report.findings).isEmpty()
    }

    @Test
    fun `뉴스가 skipped 만 쌓이고 발송 0건이면 알린다`() {
        givenHealthy(emptyList())
        every { repository.newsStatusCounts(any()) } returns mapOf("skipped" to 1200L, "failed" to 2L)

        val report = service.check()

        assertThat(report.findings).hasSize(1)
        assertThat(captured()).contains("뉴스 발송 0건", "1200건")
    }

    @Test
    fun `뉴스 failed 가 많으면 원인 확인 줄을 더한다`() {
        givenHealthy(emptyList())
        every { repository.newsStatusCounts(any()) } returns mapOf("skipped" to 300L, "pushed" to 1L, "failed" to 21L)

        val report = service.check()

        assertThat(report.findings).hasSize(1)
        assertThat(captured()).contains("failed 21건")
    }

    @Test
    fun `알림 발송 실패와 7일 무발송 라우트를 모은다 — system 라우트는 제외`() {
        givenHealthy(listOf(route(1, "news"), route(2, "weather"), route(4, "system")))
        every { repository.countNotifyFailures(any()) } returns 3L
        every { repository.countRouteSuccess(2, any()) } returns 0L

        val report = service.check()

        assertThat(report.findings).hasSize(2)
        verify(exactly = 0) { repository.countRouteSuccess(4, any()) }
        assertThat(captured()).contains("알림 발송 실패 3건", "라우트 'weather' 7일간 발송 0건")
    }
}
