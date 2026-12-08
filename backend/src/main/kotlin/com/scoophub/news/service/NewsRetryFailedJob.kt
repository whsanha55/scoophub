package com.scoophub.news.service

import com.scoophub.global.schedule.ScheduledJob
import com.scoophub.news.repository.NewsArticleQueryRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode
import java.time.Clock
import java.time.Duration

private val log = KotlinLogging.logger {}

/**
 * LLM 재시도 소진(3회)으로 failed 가 된 기사를 되살려 재평가 — job_id news_retry_failed (V50 seed, 10분).
 * 워커는 15분 넘은 기사를 stale 로 skip 하므로 발행 [WINDOW] 안의 failed 만 pending 으로 돌린다.
 * LLM 이 잠깐 삐끗했을 때(30s·120s 지연 재시도까지 ~3분) 그 뒤 15분 안에 복구되면 여기서 건진다.
 * 워커 폴링(5초)이 바로 가져가므로 processPending 을 부르지 않는다.
 */
@Component
class NewsRetryFailedJob(private val repository: NewsArticleQueryRepository, private val clock: Clock) : ScheduledJob {
    override val crawler = "news"
    override val jobId = "news_retry_failed"

    override fun run(params: JsonNode) {
        val now = clock.instant()
        val reset = repository.resetFailed(now.minus(WINDOW), now, BATCH)
        if (reset > 0) {
            log.info { "news retry-failed: $reset articles back to pending" }
        }
    }

    companion object {
        val WINDOW: Duration = Duration.ofMinutes(15)
        const val BATCH = 50
    }
}
