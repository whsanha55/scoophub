package com.scoophub.system.repository

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.sql.Timestamp
import java.time.Instant

/** 자가진단 잡(quiet_failure·crawl_health)이 보는 집계 — 운영 테이블을 읽기만 한다. */
@Repository
class SelfDiagnosisQueryRepository(private val jdbc: JdbcClient) {
    data class FeedStats(val count: Long, val maxScore: Double)

    /** 기간 내 핫딜 피드 건수와 최고점 — 알림 임계(HotdealNotifySettings 기본 5.0)와 비교용 */
    fun hotdealFeedStats(since: Instant): FeedStats =
        jdbc.sql("SELECT count(*) AS n, coalesce(max(score), 0) AS top FROM hotdeal_feed_item WHERE item_at > :since")
            .param("since", Timestamp.from(since))
            .query()
            .singleRow()
            .let { FeedStats((it["n"] as Number).toLong(), (it["top"] as Number).toDouble()) }

    fun newsStatusCounts(since: Instant): Map<String, Long> =
        jdbc.sql("SELECT status, count(*) AS n FROM news_article WHERE created_at > :since GROUP BY status")
            .param("since", Timestamp.from(since))
            .query { rs, _ -> rs.getString("status") to rs.getLong("n") }
            .list()
            .toMap()

    fun countNotifyFailures(since: Instant): Long =
        jdbc.sql("SELECT count(*) FROM notify_log WHERE sent_at > :since AND status <> 'success'")
            .param("since", Timestamp.from(since))
            .query(Long::class.java)
            .single()

    fun countRouteSuccess(routeId: Long, since: Instant): Long = jdbc.sql(
        "SELECT count(*) FROM notify_log WHERE route_id = :routeId AND sent_at > :since AND status = 'success'",
    )
        .param("routeId", routeId)
        .param("since", Timestamp.from(since))
        .query(Long::class.java)
        .single()
}
