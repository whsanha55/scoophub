package com.scoophub.system

import com.scoophub.global.schedule.ScheduledJob
import com.scoophub.system.service.CrawlHealthService
import com.scoophub.system.service.QuietFailureService
import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode

/** 크롤 헬스 — job_id crawl_health (V50 seed, 매일 07:00) */
@Component
class CrawlHealthJob(private val service: CrawlHealthService) : ScheduledJob {
    override val crawler = "system"
    override val jobId = "crawl_health"

    override fun run(params: JsonNode) {
        service.check()
    }
}

/** 조용한 실패 탐지 — job_id quiet_failure (V50 seed, 매일 09:00) */
@Component
class QuietFailureJob(private val service: QuietFailureService) : ScheduledJob {
    override val crawler = "system"
    override val jobId = "quiet_failure"

    override fun run(params: JsonNode) {
        service.check()
    }
}
