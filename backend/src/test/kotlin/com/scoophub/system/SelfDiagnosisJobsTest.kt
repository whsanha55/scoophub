package com.scoophub.system

import com.scoophub.system.service.CrawlHealthService
import com.scoophub.system.service.SubwayGraphCheckService
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.junit.jupiter.api.Test
import tools.jackson.databind.json.JsonMapper

class SelfDiagnosisJobsTest {
    private val crawlHealth = mockk<CrawlHealthService>(relaxed = true)
    private val subwayGraph = mockk<SubwayGraphCheckService>(relaxed = true)
    private val params = JsonMapper.builder().build().readTree("{}")
    private val job = CrawlHealthJob(crawlHealth, subwayGraph)

    @Test
    fun `지하철 데이터 점검은 새 잡이 아니라 크롤 헬스 잡(system crawl_health)이 함께 돈다`() {
        // when
        job.run(params)

        // then — 잡 id 는 그대로이고 두 점검이 한 번씩 돈다
        assertThat(job.crawler).isEqualTo("system")
        assertThat(job.jobId).isEqualTo("crawl_health")
        verify(exactly = 1) { crawlHealth.check() }
        verify(exactly = 1) { subwayGraph.check() }
    }

    @Test
    fun `한 점검이 예외를 던져도 다른 점검은 돈다 — 서로를 가리면 아무도 알지 못한다`() {
        // given — 앞 점검이 죽어도
        every { crawlHealth.check() } throws IllegalStateException("boom")

        // when / then — 뒤 점검은 돈다
        assertThatCode { job.run(params) }.doesNotThrowAnyException()
        verify(exactly = 1) { subwayGraph.check() }

        // given — 뒤 점검이 죽으면
        every { subwayGraph.check() } throws IllegalStateException("boom")

        // when / then — 앞 점검은 돌았고 예외는 밖으로 새지 않는다
        assertThatCode { job.run(params) }.doesNotThrowAnyException()
        verify(exactly = 2) { crawlHealth.check() }
    }
}
