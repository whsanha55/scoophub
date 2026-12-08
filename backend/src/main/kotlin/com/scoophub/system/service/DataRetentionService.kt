package com.scoophub.system.service

import com.scoophub.system.repository.DataRetentionQueryRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.Duration

private val log = KotlinLogging.logger {}

@Service
class DataRetentionService(
    private val repository: DataRetentionQueryRepository,
    private val jdbcTemplate: JdbcTemplate,
    private val clock: Clock,
) {
    @Transactional
    fun purge() {
        val cutoff = clock.instant().minus(RETENTION)
        val crawlLogs = repository.deleteCrawlLogsBefore(cutoff)
        val notifyLogs = repository.deleteNotifyLogsBefore(cutoff)
        val articles = repository.deleteNewsArticlesBefore(cutoff)
        log.info { "Data retention purge: crawl_logs=$crawlLogs notify_log=$notifyLogs news_article=$articles" }
    }

    /**
     * purge 직후 큰 테이블 VACUUM (ANALYZE) — 삭제로 생긴 dead tuple 공간을 재사용 가능하게 표시하고 통계를 갱신한다.
     * VACUUM 은 트랜잭션 블록 안에서 돌 수 없어 이 메서드는 트랜잭션 없이(auto-commit) 실행한다.
     * 테이블 하나가 실패해도 나머지는 계속. (2026-12: crawl_data 52MB/170행, news_article dead 12k — autovacuum 이 돌지만
     * 공간이 미반환되던 상태)
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    fun vacuum() {
        for (table in VACUUM_TABLES) {
            try {
                jdbcTemplate.execute("VACUUM (ANALYZE) $table")
            } catch (e: Exception) {
                log.warn { "VACUUM failed ($table): ${e.message}" }
            }
        }
    }

    companion object {
        val RETENTION: Duration = Duration.ofDays(90)
        val VACUUM_TABLES: List<String> =
            listOf(
                "news_article",
                "stock_candles",
                "crawl_logs",
                "notify_log",
                "hotdeal_item",
                "hotdeal_feed_item",
                "crawl_data",
                "stock_sigma",
            )
    }
}
