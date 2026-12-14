package com.scoophub.home

import com.scoophub.TestcontainersConfiguration
import com.scoophub.global.schedule.repository.CrawlScheduleRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate

/** V54__home_compare.sql 계약 — 잡 시드·표본 유니크·CASCADE 삭제 */
@SpringBootTest
@Import(TestcontainersConfiguration::class)
class HomeSchemaTest @Autowired constructor(
    private val jdbcClient: JdbcClient,
    private val transactionTemplate: TransactionTemplate,
    private val scheduleRepository: CrawlScheduleRepository,
) {
    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    @BeforeEach
    fun clean() = fixtures.clean()

    @Test
    fun `crawl_schedule 시드는 꺼진 채 평일 출근 슬롯 네 개로 등록된다`() {
        // when
        val row = scheduleRepository.findByCrawlerAndJobId("home", "home_measure")

        // then — 완성 전까지 켜지 않는다 (enabled = false)
        assertThat(row?.scheduleType).isEqualTo("cron")
        assertThat(row?.schedules).containsExactly("30 7 * * 1-5", "0 8 * * 1-5", "30 8 * * 1-5", "0 9 * * 1-5")
        assertThat(row?.enabled).isFalse()
    }

    @Test
    fun `같은 구간·수단·슬롯·날짜의 표본은 한 번만 저장된다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = HomeTestFixtures.TODAY,
            minutes = 22,
        )

        // when
        val thrown = assertThrows<DuplicateKeyException> {
            fixtures.insertSample(
                leg.candidateId,
                leg.destinationId,
                slot = "0730",
                date = HomeTestFixtures.TODAY,
                minutes = 23,
            )
        }

        // then — UNIQUE(candidate_id, destination_id, mode, slot, measured_date). 먼저 저장한 표본은 그대로다
        assertThat(thrown.mostSpecificCause.message).contains("ux_home_leg_sample_slot")
        val kept = jdbcClient.sql("SELECT minutes FROM home_leg_sample").query(Int::class.java).single()
        assertThat(kept).isEqualTo(22)
    }

    @Test
    fun `노트를 지우면 목적지·후보지·표본이 함께 지워진다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = HomeTestFixtures.TODAY,
            minutes = 22,
        )

        // when
        jdbcClient.sql("DELETE FROM home_note WHERE id = :id").param("id", leg.noteId).update()

        // then — FK ON DELETE CASCADE
        assertThat(fixtures.countNotes()).isZero()
        assertThat(fixtures.countDestinations()).isZero()
        assertThat(fixtures.countCandidates()).isZero()
        assertThat(fixtures.countSamples()).isZero()
    }
}
