package com.scoophub.home.job

import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.home.service.HomeHolidayCalendar
import com.scoophub.home.service.HomeLegMeasureService
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomeMeasureResult
import com.scoophub.home.vo.HomeSlotRunReport
import io.mockk.Runs
import io.mockk.every
import io.mockk.just
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.junit.jupiter.api.Test
import org.springframework.core.io.DefaultResourceLoader
import tools.jackson.databind.node.JsonNodeFactory
import java.time.Clock
import java.time.LocalDateTime
import java.time.ZoneOffset

/** 출근 슬롯 잡 — 실행 여부 판정과 알림. 측정·상한·알림 전송은 협력 객체이고 호출 인자만 본다 */
class HomeMeasureJobTest {
    private val measureService = mockk<HomeLegMeasureService>()
    private val notifyRouter = mockk<NotifyRouter>()
    private val holidays = HomeHolidayCalendar(DefaultResourceLoader())
    private val params = JsonNodeFactory.instance.objectNode()

    @Test
    fun `잡은 crawler home, job_id home_measure 로 등록된다`() {
        val job = jobAt("2026-12-15T07:30:00")
        assertThat(job.crawler).isEqualTo("home")
        assertThat(job.jobId).isEqualTo("home_measure")
    }

    @Test
    fun `알림 카테고리는 자가진단이 쓰는 system 와일드카드 라우트에 실리는 system 이다`() {
        assertThat(HomeMeasureJob.CATEGORY).isEqualTo("system")
    }

    @Test
    fun `출근 슬롯 시각에 실행되면 그 슬롯을 잰다`() {
        every { measureService.measureCommuteSlot("0730") } returns report("0730")

        jobAt("2026-12-15T07:30:00").run(params)

        verify(exactly = 1) { measureService.measureCommuteSlot("0730") }
    }

    @Test
    fun `네 출근 슬롯을 KST 시각으로 찾는다 — UTC 날짜로는 전날 밤이다`() {
        every { measureService.measureCommuteSlot(any()) } answers { report(firstArg()) }
        val expected = mapOf(
            "07:30:00" to "0730",
            "08:00:00" to "0800",
            "08:30:00" to "0830",
            "09:00:00" to "0900",
        )

        expected.forEach { (time, slot) -> jobAt("2026-12-15T$time").run(params) }

        expected.values.forEach { slot -> verify(exactly = 1) { measureService.measureCommuteSlot(slot) } }
    }

    @Test
    fun `슬롯 10초 전부터 슬롯으로 본다`() {
        every { measureService.measureCommuteSlot("0730") } returns report("0730")

        jobAt("2026-12-15T07:29:50").run(params)

        verify(exactly = 1) { measureService.measureCommuteSlot("0730") }
    }

    @Test
    fun `슬롯 10초 전보다 이르면 슬롯 밖 실행이다`() {
        jobAt("2026-12-15T07:29:49").run(params)

        verify(exactly = 0) { measureService.measureCommuteSlot(any()) }
    }

    @Test
    fun `슬롯 5분 뒤까지는 잰다`() {
        every { measureService.measureCommuteSlot("0730") } returns report("0730")

        jobAt("2026-12-15T07:35:00").run(params)

        verify(exactly = 1) { measureService.measureCommuteSlot("0730") }
    }

    @Test
    fun `슬롯 5분이 지나면 늦어서 재지 않는다`() {
        jobAt("2026-12-15T07:35:01").run(params)

        verify(exactly = 0) { measureService.measureCommuteSlot(any()) }
    }

    @Test
    fun `슬롯 사이의 시각은 슬롯 밖 실행이다`() {
        jobAt("2026-12-15T08:10:00").run(params)
        jobAt("2026-12-15T12:00:00").run(params)
        jobAt("2026-12-15T23:59:00").run(params)

        verify(exactly = 0) { measureService.measureCommuteSlot(any()) }
    }

    @Test
    fun `주말에는 재지 않는다`() {
        jobAt("2026-12-19T07:30:00").run(params) // 토요일
        jobAt("2026-12-20T07:30:00").run(params) // 일요일

        verify(exactly = 0) { measureService.measureCommuteSlot(any()) }
    }

    @Test
    fun `공휴일에는 재지 않는다`() {
        jobAt("2026-12-25T07:30:00").run(params) // 기독탄신일 (금)
        jobAt("2026-10-05T08:30:00").run(params) // 대체공휴일 (월)

        verify(exactly = 0) { measureService.measureCommuteSlot(any()) }
    }

    @Test
    fun `실패 구간이 없고 상한에 닿지 않으면 알리지 않는다`() {
        every { measureService.measureCommuteSlot("0730") } returns report("0730")
        every { notifyRouter.dispatch(any(), any(), any(), any()) } just Runs

        jobAt("2026-12-15T07:30:00").run(params)

        verify(exactly = 0) { notifyRouter.dispatch(any(), any(), any(), any()) }
    }

    @Test
    fun `실패 구간이 있으면 자가진단과 같은 system 라우트로 알림을 정확히 한 장 보낸다`() {
        every { measureService.measureCommuteSlot("0730") } returns report(
            "0730",
            legCount = 5,
            succeeded = 3,
            failed = listOf(
                HomeMeasureResult.Failure(candidateId = 12, destinationId = 3, reason = "HTTP 429"),
                HomeMeasureResult.Failure(candidateId = 14, destinationId = 3, reason = "경로 없음"),
            ),
        )
        val message = slot<NotifyMessage>()
        every { notifyRouter.dispatch(any(), any(), any(), capture(message)) } just Runs

        jobAt("2026-12-15T07:30:00").run(params)

        verify(exactly = 1) { notifyRouter.dispatch(any(), any(), any(), any()) }
        verify(exactly = 1) {
            notifyRouter.dispatch(
                "system",
                "home-measure",
                "system:home-measure:2026-12-15:0730",
                any(),
            )
        }
        val text = message.captured.text
        assertThat(text.lines()).hasSize(3)
        assertThat(text).contains("12/15", "07:30", "구간 5", "성공 3", "실패 2")
        assertThat(text).contains("후보 12 / 목적지 3: HTTP 429")
        assertThat(text).contains("후보 14 / 목적지 3: 경로 없음")
    }

    @Test
    fun `실패 구간이 10개를 넘으면 10개만 적고 나머지는 원인별 건수로 묶어 1500자 안에 끝낸다`() {
        // given — 60개 실패: HTTP 429 × 40, 경로 없음 × 20
        fun sameFailures(reason: String, count: Int): List<HomeMeasureResult.Failure> =
            (1..count).map { HomeMeasureResult.Failure(candidateId = it.toLong(), destinationId = 3, reason = reason) }
        val failures = sameFailures("HTTP 429", 40) + sameFailures("경로 없음", 20)
        every { measureService.measureCommuteSlot("0730") } returns
            report("0730", legCount = 70, succeeded = 10, failed = failures)
        val message = slot<NotifyMessage>()
        every { notifyRouter.dispatch(any(), any(), any(), capture(message)) } just Runs

        // when
        jobAt("2026-12-15T07:30:00").run(params)

        // then — 앞의 10구간만 줄로 적고(11번째부터는 없다) 나머지 50구간은 원인별로 센다
        val text = message.captured.text
        assertThat(text).contains("실패 60")
        assertThat(text).contains("후보 10 / 목적지 3: HTTP 429")
        assertThat(text).doesNotContain("후보 11 /")
        assertThat(text).contains("…외 50구간 — HTTP 429 30건 · 경로 없음 20건")
        assertThat(text.length).isLessThan(HomeMeasureJob.MAX_ALERT_LENGTH)
        assertThat(text.length).isLessThan(1500)
    }

    @Test
    fun `측정이 예외로 끝나면 그 슬롯의 실행 실패 알림을 한 장 보내고 예외 메시지는 싣지 않는다`() {
        // given — 저장소 장애 등 카카오 실패가 아닌 예외
        every { measureService.measureCommuteSlot("0730") } throws IllegalStateException("db down at 127.0.0.1")
        val message = slot<NotifyMessage>()
        every { notifyRouter.dispatch(any(), any(), any(), capture(message)) } just Runs

        // when — 잡은 조용히 끝난다 (알림과 ERROR 로그로 충분하다)
        assertThatCode { jobAt("2026-12-15T07:30:00").run(params) }.doesNotThrowAnyException()

        // then — 같은 라우트·같은 중복 키(슬롯 포함)로 한 장, 본문에는 예외 종류만
        verify(exactly = 1) { notifyRouter.dispatch(any(), any(), any(), any()) }
        verify(exactly = 1) {
            notifyRouter.dispatch("system", "home-measure", "system:home-measure:2026-12-15:0730", any())
        }
        val text = message.captured.text
        assertThat(text.lines()).containsExactly(
            "<b>🏠 사는곳 비교 측정</b> — 12/15 07:30 슬롯",
            "• 측정 실행 실패 — IllegalStateException",
        )
        assertThat(text).doesNotContain("db down", "127.0.0.1")
    }

    @Test
    fun `일일 상한에 닿으면 멈춘 구간 수와 함께 알림을 한 장 보낸다`() {
        every { measureService.measureCommuteSlot("0800") } returns
            report("0800", legCount = 10, succeeded = 7, capReached = true)
        val message = slot<NotifyMessage>()
        every { notifyRouter.dispatch(any(), any(), any(), capture(message)) } just Runs

        jobAt("2026-12-15T08:00:00").run(params)

        verify(exactly = 1) { notifyRouter.dispatch(any(), any(), any(), any()) }
        assertThat(message.captured.text).contains("08:00", "일일 상한 도달", "남은 3구간")
    }

    @Test
    fun `실패와 상한이 함께여도 알림은 한 장이다`() {
        every { measureService.measureCommuteSlot("0900") } returns report(
            "0900",
            legCount = 4,
            succeeded = 2,
            failed = listOf(HomeMeasureResult.Failure(candidateId = 7, destinationId = 1, reason = "호출 실패")),
            capReached = true,
        )
        every { notifyRouter.dispatch(any(), any(), any(), any()) } just Runs

        jobAt("2026-12-15T09:00:00").run(params)

        verify(exactly = 1) { notifyRouter.dispatch(any(), any(), any(), any()) }
    }

    @Test
    fun `알림을 보내다 실패해도 잡은 조용히 끝난다`() {
        every { measureService.measureCommuteSlot("0730") } returns report(
            "0730",
            succeeded = 1,
            failed = listOf(HomeMeasureResult.Failure(candidateId = 7, destinationId = 1, reason = "경로 없음")),
        )
        every { notifyRouter.dispatch(any(), any(), any(), any()) } throws IllegalStateException("route lookup failed")

        assertThatCode { jobAt("2026-12-15T07:30:00").run(params) }.doesNotThrowAnyException()
    }

    @Test
    fun `알림 본문의 원인은 HTML 특수문자를 덜어낸다`() {
        every { measureService.measureCommuteSlot("0730") } returns report(
            "0730",
            succeeded = 1,
            failed = listOf(HomeMeasureResult.Failure(candidateId = 7, destinationId = 1, reason = "HTTP <500>")),
            capReached = true,
        )
        val message = slot<NotifyMessage>()
        every { notifyRouter.dispatch(any(), any(), any(), capture(message)) } just Runs

        jobAt("2026-12-15T07:30:00").run(params)

        assertThat(message.captured.text).doesNotContain("<500>").contains("&lt;500&gt;")
    }

    private fun jobAt(kst: String): HomeMeasureJob {
        val instant = LocalDateTime.parse(kst).atZone(HomeKst.ZONE).toInstant()
        val clock = Clock.fixed(instant, ZoneOffset.UTC)
        return HomeMeasureJob(measureService, notifyRouter, holidays, clock)
    }

    private fun report(
        slot: String,
        legCount: Int = 2,
        succeeded: Int = legCount,
        failed: List<HomeMeasureResult.Failure> = emptyList(),
        capReached: Boolean = false,
    ): HomeSlotRunReport = HomeSlotRunReport(slot, legCount, succeeded, failed, capReached)
}
