package com.scoophub.system.service

import com.scoophub.global.crawl.Crawler
import com.scoophub.global.crawl.enums.CrawlStatusEnum
import com.scoophub.global.crawl.repository.CrawlLogRepository
import com.scoophub.global.notify.NotifyCard
import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.global.schedule.repository.CrawlScheduleRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.data.domain.Limit
import org.springframework.stereotype.Service
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId

private val log = KotlinLogging.logger {}

/**
 * 크롤 헬스 — 활성 크롤 잡을 매일 한 번 훑는다.
 *  1. 마지막 로그가 예상 주기의 [STREAK]배(interval, 최소 [MIN_MAX_AGE])·cron 은 [CRON_MAX_AGE]를 넘으면 "돌지 않는 잡".
 *  2. 최근 [STREAK]건이 모두 ERROR 면 자동 비활성(시스템 관리 화면에서 재활성) + 알림, 모두 non-success 면 경고만.
 * 로그가 한 번도 없는 잡(system 잡 등)은 판단 근거가 없어 건너뛴다. 알림은 발견이 있을 때만 한 장.
 */
@Service
class CrawlHealthService(
    private val scheduleRepository: CrawlScheduleRepository,
    private val crawlLogRepository: CrawlLogRepository,
    private val crawlers: List<Crawler>,
    private val scheduleService: SystemScheduleService,
    private val notifyRouter: NotifyRouter,
    private val clock: Clock,
) {
    data class Report(
        val stale: List<String>,
        val disabled: List<String>,
        val warned: List<String>,
        val alerted: Boolean,
    )

    fun check(): Report {
        val now = clock.instant()
        val stale = mutableListOf<String>()
        val disabled = mutableListOf<String>()
        val warned = mutableListOf<String>()
        for (row in scheduleRepository.findAll().filter { it.enabled }) {
            val name = "${row.crawler}/${row.jobId}"
            // 로그 식별: `{crawler}_crawler` 잡은 Crawler 빈의 (name, detail) — seed 의 job_id 와 로그의 crawler_detail 이 다르다
            // (weather_crawler → forecast). 그 외 잡(stock 등)은 (crawler, job_id) 그대로. 크롤러 전체 로그로 넓히지 않는다 —
            // news/rss 같은 다른 잡의 옛 로그를 news_retry_failed(로그 없는 잡) 의 것으로 오판한 오탐(12/09 07:00) 방지.
            val crawlerBean = crawlers.firstOrNull { it.name == row.crawler && "${it.name}_crawler" == row.jobId }
            val logCrawler = crawlerBean?.name ?: row.crawler
            val logDetail = crawlerBean?.detail ?: row.jobId
            val logs =
                crawlLogRepository.findByCrawlerAndCrawlerDetailOrderByStartedAtDesc(
                    logCrawler,
                    logDetail,
                    Limit.of(STREAK),
                )
            val latest = logs.firstOrNull() ?: continue
            val maxAge =
                if (row.scheduleType == "interval") {
                    Duration.ofMinutes(
                        maxOf(
                            (row.scheduleMinutes ?: DEFAULT_INTERVAL_MINUTES) * STREAK.toLong(),
                            MIN_MAX_AGE.toMinutes(),
                        ),
                    )
                } else {
                    CRON_MAX_AGE
                }
            if (latest.startedAt < now.minus(maxAge)) {
                stale += name
            }
            if (logs.size >= STREAK && logs.all { it.status == CrawlStatusEnum.ERROR }) {
                try {
                    scheduleService.update(row.crawler, row.jobId, null, null, enabled = false)
                    disabled += name
                } catch (e: Exception) {
                    // 비활성화에 실패해도 알림에서 빠지면 안 된다 — 경고로라도 남긴다
                    log.warn { "crawl_health: disable failed ($name): ${e.message}" }
                    warned += name
                }
            } else if (logs.size >= STREAK && logs.none { it.status == CrawlStatusEnum.SUCCESS }) {
                warned += name
            }
        }
        val lines = buildList {
            if (stale.isNotEmpty()) {
                add("🚫 <b>돌지 않는 잡 ${stale.size}개</b> — ${NotifyCard.escapeHtml(stale.joinToString(", "))}")
            }
            if (disabled.isNotEmpty()) {
                add(
                    "⛔ <b>연속 실패 ${STREAK}회로 비활성</b> — ${NotifyCard.escapeHtml(
                        disabled.joinToString(", "),
                    )} (시스템 관리 화면에서 재활성)",
                )
            }
            if (warned.isNotEmpty()) {
                add("⚠️ <b>연속 non-success</b> — ${NotifyCard.escapeHtml(warned.joinToString(", "))}")
            }
        }
        val alerted = if (lines.isEmpty()) {
            false
        } else {
            dispatch(lines, now)
        }
        return Report(stale, disabled, warned, alerted)
    }

    private fun dispatch(lines: List<String>, now: Instant): Boolean {
        val today = now.atZone(SEOUL).toLocalDate()
        val text = "🩺 <b>크롤 헬스 점검</b>\n" + lines.joinToString("\n")
        return try {
            notifyRouter.dispatch(CATEGORY, PURPOSE, "$CATEGORY:$PURPOSE:$today", NotifyMessage(text))
            true
        } catch (e: Exception) {
            log.warn { "crawl_health alert dispatch failed: ${e.message}" }
            false
        }
    }

    companion object {
        const val CATEGORY = "system"
        const val PURPOSE = "crawl-health"
        const val STREAK = 3
        const val DEFAULT_INTERVAL_MINUTES = 60
        val MIN_MAX_AGE: Duration = Duration.ofHours(2)
        val CRON_MAX_AGE: Duration = Duration.ofHours(26)
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
