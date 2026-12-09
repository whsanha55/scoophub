package com.scoophub.system.service

import com.scoophub.global.notify.NotifyCard
import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.global.notify.repository.NotifyRouteRepository
import com.scoophub.system.repository.SelfDiagnosisQueryRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.util.Locale

private val log = KotlinLogging.logger {}

/**
 * 조용한 실패 탐지 — 입력(수집)은 계속 되는데 출력(알림)이 0인 파이프라인을 매일 한 번 찾는다.
 * 크롤은 성공 로그를 남기므로 watchdog 이 못 보는 영역(2026-12: 핫딜 7일 38건 수집·알림 0건을 아무도 몰랐다).
 * 발견이 있을 때만 한 장을 system 라우트로 보낸다.
 */
@Service
class QuietFailureService(
    private val repository: SelfDiagnosisQueryRepository,
    private val routeRepository: NotifyRouteRepository,
    private val notifyRouter: NotifyRouter,
    private val clock: Clock,
) {
    data class Report(val findings: List<String>, val alerted: Boolean)

    fun check(): Report {
        val now = clock.instant()
        val since = now.minus(WINDOW)
        val findings = mutableListOf<String>()

        val hot = repository.hotdealFeedStats(since)
        if (hot.count >= HOTDEAL_MIN_ITEMS && hot.maxScore < HOTDEAL_NOTIFY_THRESHOLD) {
            findings +=
                "🛒 <b>핫딜 알림 0건</b> — 24시간 ${hot.count}건 수집·최고점 ${String.format(
                    Locale.ROOT,
                    "%.1f",
                    hot.maxScore,
                )} &lt; " +
                "임계 $HOTDEAL_NOTIFY_THRESHOLD. 관심도 프로필이 비어 있으면 점수가 오르지 않는다"
        }

        val notifyFailed = repository.countNotifyFailures(since)
        if (notifyFailed > 0) {
            findings += "📮 <b>알림 발송 실패 ${notifyFailed}건</b>(24h) — notify_log.error 확인"
        }

        for (route in routeRepository.findAll().filter { it.enabled && it.category != CrawlHealthService.CATEGORY }) {
            if (repository.countRouteSuccess(route.id, now.minus(ROUTE_SILENCE)) == 0L) {
                findings +=
                    "🔇 라우트 '${NotifyCard.escapeHtml(route.category)}' ${ROUTE_SILENCE.toDays()}일간 발송 0건 " +
                    "(channel ${route.channel})"
            }
        }

        val alerted = if (findings.isEmpty()) {
            false
        } else {
            dispatch(findings, now)
        }
        return Report(findings, alerted)
    }

    private fun dispatch(findings: List<String>, now: Instant): Boolean {
        val today = now.atZone(SEOUL).toLocalDate()
        val text = "🩺 <b>조용한 실패 점검</b>\n" + findings.joinToString("\n")
        return try {
            notifyRouter.dispatch(
                CrawlHealthService.CATEGORY,
                PURPOSE,
                "${CrawlHealthService.CATEGORY}:$PURPOSE:$today",
                NotifyMessage(text),
            )
            true
        } catch (e: Exception) {
            log.warn { "quiet_failure alert dispatch failed: ${e.message}" }
            false
        }
    }

    companion object {
        const val PURPOSE = "quiet-failure"
        val WINDOW: Duration = Duration.ofHours(24)
        val ROUTE_SILENCE: Duration = Duration.ofDays(7)
        const val HOTDEAL_MIN_ITEMS = 5L
        const val HOTDEAL_NOTIFY_THRESHOLD = 5.0 // HotdealNotifySettings 기본값과 같다
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
