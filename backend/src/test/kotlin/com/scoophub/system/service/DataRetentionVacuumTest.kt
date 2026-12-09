package com.scoophub.system.service

import com.scoophub.system.DataRetentionJob
import com.scoophub.system.repository.DataRetentionQueryRepository
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import io.mockk.verifyOrder
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class DataRetentionVacuumTest {
    private val clock = Clock.fixed(Instant.parse("2026-12-07T19:00:00Z"), ZoneOffset.UTC) // 12/08 04:00 KST
    private val repository = mockk<DataRetentionQueryRepository>(relaxed = true)
    private val jdbcTemplate = mockk<JdbcTemplate>(relaxed = true)
    private val service = DataRetentionService(repository, jdbcTemplate, clock)

    @Test
    fun `purge 후 큰 테이블 전부 VACUUM ANALYZE`() {
        every { repository.deleteCrawlLogsBefore(any()) } returns 10

        service.vacuum()

        DataRetentionService.VACUUM_TABLES.forEach { table ->
            verify(exactly = 1) { jdbcTemplate.execute("VACUUM (ANALYZE) $table") }
        }
        assertThat(
            DataRetentionService.VACUUM_TABLES,
        ).contains("stock_candles", "crawl_data").doesNotContain("news_article")
    }

    @Test
    fun `한 테이블이 실패해도 나머지는 계속한다`() {
        every { jdbcTemplate.execute("VACUUM (ANALYZE) news_article") } throws IllegalStateException("lock timeout")

        service.vacuum()

        verify(exactly = 1) { jdbcTemplate.execute("VACUUM (ANALYZE) stock_candles") }
        verify(exactly = 1) { jdbcTemplate.execute("VACUUM (ANALYZE) stock_sigma") }
    }

    @Test
    fun `잡은 purge 다음 vacuum 순서로 부른다`() {
        val mockService = mockk<DataRetentionService>(relaxed = true)

        DataRetentionJob(mockService).run(JsonMapper.builder().build().readTree("{}"))

        verifyOrder {
            mockService.purge()
            mockService.vacuum()
        }
    }
}
