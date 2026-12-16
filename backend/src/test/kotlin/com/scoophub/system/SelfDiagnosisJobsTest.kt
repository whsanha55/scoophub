package com.scoophub.system

import com.scoophub.system.service.CrawlHealthService
import com.scoophub.system.service.SubwayGraphCheckService
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import tools.jackson.databind.json.JsonMapper

class SelfDiagnosisJobsTest {
    private val crawlHealth = mockk<CrawlHealthService>(relaxed = true)
    private val subwayGraph = mockk<SubwayGraphCheckService>(relaxed = true)
    private val params = JsonMapper.builder().build().readTree("{}")

    @Test
    fun `지하철 데이터 점검은 새 잡이 아니라 크롤 헬스 잡(system crawl_health)이 함께 돈다`() {
        // given
        val job = CrawlHealthJob(crawlHealth, subwayGraph)

        // when
        job.run(params)

        // then — 잡 id 는 그대로이고 두 점검이 한 번씩 돈다
        assertThat(job.crawler).isEqualTo("system")
        assertThat(job.jobId).isEqualTo("crawl_health")
        verify(exactly = 1) { crawlHealth.check() }
        verify(exactly = 1) { subwayGraph.check() }
    }
}
