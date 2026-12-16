package com.scoophub.system

import com.scoophub.global.schedule.ScheduledJob
import com.scoophub.system.service.CrawlHealthService
import com.scoophub.system.service.QuietFailureService
import com.scoophub.system.service.SubwayGraphCheckService
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode

private val log = KotlinLogging.logger {}

/**
 * 크롤 헬스 — job_id crawl_health (V50 seed, 매일 07:00).
 * 지하철 데이터·그래프 점검도 이 잡이 함께 돈다 — 사는곳 비교에는 새 잡을 달지 않기로 했다(ADR-0007).
 * 두 점검은 각자 실패가 있을 때만 한 장씩 system 라우트로 보낸다.
 */
@Component
class CrawlHealthJob(
    private val service: CrawlHealthService,
    private val subwayGraphCheckService: SubwayGraphCheckService,
) : ScheduledJob {
    override val crawler = "system"
    override val jobId = "crawl_health"

    override fun run(params: JsonNode) {
        // 한 점검이 던진 예외가 다른 점검을 건너뛰게 두면 자가진단끼리 서로를 가린다 — 각자 잡아 로그만 남긴다
        runIsolated("crawl_health") { service.check() }
        runIsolated("subway_graph") { subwayGraphCheckService.check() }
    }

    private fun runIsolated(name: String, check: () -> Unit) {
        try {
            check()
        } catch (e: Exception) {
            log.error(e) { "$name check failed: ${e.message}" }
        }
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
