package com.scoophub.home.job

import com.scoophub.global.notify.NotifyCard.Companion.escapeHtml
import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.global.schedule.ScheduledJob
import com.scoophub.home.repository.HomeLegStatQueryRepository
import com.scoophub.home.service.HomeHolidayCalendar
import com.scoophub.home.service.HomeLegMeasureService
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomeSlotRunReport
import com.scoophub.system.service.CrawlHealthService
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter

private val log = KotlinLogging.logger {}

/**
 * 사는곳 비교 출근 슬롯 측정 잡 — crawler `home`, job_id `home_measure` (V54 가 평일 슬롯 4개의 cron 으로 넣어 두었고 꺼져 있다).
 *
 * 1. 지금(KST)이 주말·공휴일이면 재지 않는다
 * 2. 슬롯 시각 − 10초 ~ + 5분 안의 실행만 그 슬롯을 잰다 — 그 밖의 실행(수동·재시작)은 "슬롯 밖 실행"으로 건너뛴다
 * 3. 구간마다의 규칙(최근 14일 안에 연 노트·도착 시각보다 늦은 슬롯·일일 상한)은 HomeLegMeasureService 가 지킨다
 * 4. 실패한 구간이 있거나 일일 상한에 닿았으면 자가진단과 같은 system 라우트로 알림을 한 장 보낸다 — 구간 id 와 원인만, 이름·주소는 없다
 */
@Component
class HomeMeasureJob(
    private val measureService: HomeLegMeasureService,
    private val notifyRouter: NotifyRouter,
    private val holidays: HomeHolidayCalendar,
    private val clock: Clock,
) : ScheduledJob {
    override val crawler: String = CRAWLER
    override val jobId: String = JOB_ID

    override fun run(params: JsonNode) {
        val now = clock.instant().atZone(HomeKst.ZONE)
        if (isRestDay(now.toLocalDate())) {
            log.info { "home_measure: 주말·공휴일이라 건너뛴다" }
            return
        }
        // 슬롯은 시각이 이른 순서고 서로 30분 간격이라 창(최대 5분)이 겹치지 않는다 — 처음 맞는 것 하나만 잰다
        val slot = HomeLegStatQueryRepository.COMMUTE_SLOTS.firstOrNull {
            inWindow(now.toLocalTime(), HomeLegMeasureService.slotTime(it))
        }
        if (slot == null) {
            log.info { "home_measure: 슬롯 밖 실행" }
            return
        }
        val report = measureService.measureCommuteSlot(slot)
        log.info {
            "home_measure: slot=$slot legs=${report.legCount} ok=${report.succeeded} failed=${report.failed.size} cap=${report.capReached}"
        }
        if (report.failed.isNotEmpty() || report.capReached) {
            alert(slot, report, now.toLocalDate())
        }
    }

    private fun isRestDay(date: LocalDate): Boolean =
        date.dayOfWeek == DayOfWeek.SATURDAY || date.dayOfWeek == DayOfWeek.SUNDAY || holidays.isHoliday(date)

    private fun inWindow(time: LocalTime, slot: LocalTime): Boolean =
        !time.isBefore(slot.minusSeconds(EARLY_SECONDS)) && !time.isAfter(slot.plusMinutes(LATE_MINUTES))

    private fun alert(slot: String, report: HomeSlotRunReport, today: LocalDate) {
        val slotLabel = HomeLegMeasureService.slotTime(slot).format(SLOT_FORMAT)
        val text = buildString {
            append("<b>🏠 사는곳 비교 측정</b> — ${today.monthValue}/${today.dayOfMonth} $slotLabel 슬롯")
            append(" · 구간 ${report.legCount} · 성공 ${report.succeeded} · 실패 ${report.failed.size}")
            report.failed.forEach {
                append("\n• 후보 ${it.candidateId} / 목적지 ${it.destinationId}: ${escapeHtml(it.reason)}")
            }
            val skippedByCap = report.legCount - report.succeeded - report.failed.size
            if (report.capReached) {
                append("\n• 일일 상한 도달 — 남은 ${skippedByCap}구간을 재지 않았다")
            }
        }
        try {
            notifyRouter.dispatch(
                CrawlHealthService.CATEGORY,
                PURPOSE,
                "${CrawlHealthService.CATEGORY}:$PURPOSE:$today:$slot",
                NotifyMessage(text),
            )
        } catch (e: Exception) {
            // 알림이 잡을 깨면 안 된다 — 원인 타입만 남긴다
            log.warn { "home_measure alert dispatch failed: ${e.javaClass.simpleName}" }
        }
    }

    companion object {
        const val CRAWLER = "home"
        const val JOB_ID = "home_measure"

        /** notify_routes.purpose — 자가진단이 쓴 system 와일드카드 라우트에 같이 실린다 */
        const val PURPOSE = "home-measure"

        /** 슬롯 시각 직전까지는 미리 당긴 실행으로 보고 슬롯으로 잰다 (트리거가 몇 초 일찍 울릴 수 있다) */
        private const val EARLY_SECONDS = 10L

        /** 슬롯이 지나도 이 시간 안이면 아직 그 슬롯의 시간대로 본다 */
        private const val LATE_MINUTES = 5L
        private val SLOT_FORMAT: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")
    }
}
