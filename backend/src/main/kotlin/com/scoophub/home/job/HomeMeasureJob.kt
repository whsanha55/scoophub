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
 * 4. 실패한 구간이 있거나 일일 상한에 닿았으면 자가진단과 같은 system 라우트로 알림을 한 장 보낸다 — 구간 id 와 원인만, 이름·주소는 없다.
 *    실패 구간은 앞의 10개만 줄로 적고 나머지는 원인별 건수로 묶어 본문을 [MAX_ALERT_LENGTH]자 안에 둔다
 * 5. 측정이 예외로 끝나면(카카오 실패는 보고서의 실패로 건너오므로 저장 장애 같은 것) 스택은 ERROR 로그에 남기고
 *    같은 라우트로 "측정 실행 실패 — 예외 종류" 알림을 한 장 보낸다 — 예외 메시지는 주소·좌표를 담을 수 있어 싣지 않는다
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
        val today = now.toLocalDate()
        val report = try {
            measureService.measureCommuteSlot(slot)
        } catch (e: Exception) {
            // 잡을 깨면 스케줄러가 같은 예외를 또 로그한다 — 여기서 로그·알림으로 끝낸다
            log.error(e) { "home_measure: measure threw. slot=$slot" }
            sendAlert(slot, today) { text -> text.append("\n• 측정 실행 실패 — ${escapeHtml(e.javaClass.simpleName)}") }
            return
        }
        log.info {
            "home_measure: slot=$slot legs=${report.legCount} ok=${report.succeeded} failed=${report.failed.size} cap=${report.capReached}"
        }
        if (report.failed.isNotEmpty() || report.capReached) {
            alert(slot, report, today)
        }
    }

    private fun isRestDay(date: LocalDate): Boolean =
        date.dayOfWeek == DayOfWeek.SATURDAY || date.dayOfWeek == DayOfWeek.SUNDAY || holidays.isHoliday(date)

    private fun inWindow(time: LocalTime, slot: LocalTime): Boolean =
        !time.isBefore(slot.minusSeconds(EARLY_SECONDS)) && !time.isAfter(slot.plusMinutes(LATE_MINUTES))

    private fun alert(slot: String, report: HomeSlotRunReport, today: LocalDate) = sendAlert(slot, today) { text ->
        text.append(" · 구간 ${report.legCount} · 성공 ${report.succeeded} · 실패 ${report.failed.size}")
        // 실패가 많으면 앞의 몇 개만 줄로 적고 나머지는 원인별로 센다 — 본문이 메신저 길이 제한을 넘지 않게
        val listed = report.failed.take(MAX_LISTED_FAILURES)
        listed.forEach {
            text.append("\n• 후보 ${it.candidateId} / 목적지 ${it.destinationId}: ${escapeHtml(it.reason)}")
        }
        val rest = report.failed.drop(listed.size)
        if (rest.isNotEmpty()) {
            val countsByReason = rest.groupingBy { it.reason }.eachCount()
            val byReason = countsByReason.entries.joinToString(" · ") { "${escapeHtml(it.key)} ${it.value}건" }
            text.append("\n• …외 ${rest.size}구간 — $byReason")
        }
        if (report.capReached) {
            val skippedByCap = report.legCount - report.succeeded - report.failed.size
            text.append("\n• 일일 상한 도달 — 남은 ${skippedByCap}구간을 재지 않았다")
        }
    }

    private fun header(slot: String, today: LocalDate): String {
        val slotLabel = HomeLegMeasureService.slotTime(slot).format(SLOT_FORMAT)
        return "<b>🏠 사는곳 비교 측정</b> — ${today.monthValue}/${today.dayOfMonth} $slotLabel 슬롯"
    }

    /** 알림 한 장 — 중복 키에 슬롯이 들어 있어 슬롯마다 한 번만 간다 */
    private fun sendAlert(slot: String, today: LocalDate, body: (StringBuilder) -> Unit) {
        val text = buildString {
            append(header(slot, today))
            body(this)
        }
        try {
            notifyRouter.dispatch(
                CATEGORY,
                PURPOSE,
                "$CATEGORY:$PURPOSE:$today:$slot",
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

        /**
         * notify_routes.category — 자가진단(CrawlHealthService) 알림과 같은 system 와일드카드 라우트에 실린다.
         * system 서비스를 상수 하나 때문에 의존하지 않고 같은 값을 따로 둔다
         */
        const val CATEGORY = "system"

        /** notify_routes.purpose — 자가진단이 쓴 system 와일드카드 라우트에 같이 실린다 */
        const val PURPOSE = "home-measure"

        /** 알림에 줄로 적는 실패 구간 수 — 나머지는 원인별 건수로 묶는다 */
        const val MAX_LISTED_FAILURES = 10

        /** 알림 본문 길이 상한 — 메신저마다 1~2천 자 제한이 있다. 줄 10개와 원인별 집계면 그 안에 들어온다 */
        const val MAX_ALERT_LENGTH = 1500

        /** 슬롯 시각 직전까지는 미리 당긴 실행으로 보고 슬롯으로 잰다 (트리거가 몇 초 일찍 울릴 수 있다) */
        private const val EARLY_SECONDS = 10L

        /** 슬롯이 지나도 이 시간 안이면 아직 그 슬롯의 시간대로 본다 */
        private const val LATE_MINUTES = 5L
        private val SLOT_FORMAT: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")
    }
}
