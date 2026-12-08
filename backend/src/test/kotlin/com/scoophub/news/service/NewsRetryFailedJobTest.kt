package com.scoophub.news.service

import com.scoophub.news.repository.NewsArticleQueryRepository
import io.mockk.mockk
import io.mockk.verify
import org.junit.jupiter.api.Test
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset

class NewsRetryFailedJobTest {
    private val now: Instant = Instant.parse("2026-12-08T01:00:00Z")
    private val clock = Clock.fixed(now, ZoneOffset.UTC)
    private val repository = mockk<NewsArticleQueryRepository>(relaxed = true)
    private val job = NewsRetryFailedJob(repository, clock)

    @Test
    fun `발행 15분 이내 failed 만 pending 으로 되돌린다 — 워커가 가져가도록 processPending 은 부르지 않는다`() {
        job.run(JsonMapper.builder().build().readTree("{}"))

        verify(exactly = 1) { repository.resetFailed(now.minus(Duration.ofMinutes(15)), now, 50) }
    }
}
