package com.scoophub.home

import com.scoophub.TestcontainersConfiguration
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient

/** V57__home_drop_notes.sql 계약 — 노트·측정 테이블과 출근 슬롯 잡이 없고, 사용량·지하철 테이블은 남는다 */
@SpringBootTest
@Import(TestcontainersConfiguration::class)
class HomeSchemaTest @Autowired constructor(private val jdbcClient: JdbcClient) {

    private fun tableExists(name: String): Boolean =
        jdbcClient.sql("SELECT to_regclass(:name) IS NOT NULL").param("name", name).query(Boolean::class.java).single()

    @Test
    fun `노트·목적지·후보지·표본 테이블은 지워지고 사용량·지하철 테이블은 남는다`() {
        assertThat(listOf("home_note", "home_destination", "home_candidate", "home_leg_sample").map(::tableExists))
            .containsOnly(false)
        assertThat(listOf("home_api_usage", "subway_stations", "subway_edges").map(::tableExists)).containsOnly(true)
    }

    @Test
    fun `출근 슬롯 측정 잡은 crawl_schedule 에서 지워진다`() {
        val count = jdbcClient.sql("SELECT count(*) FROM crawl_schedule WHERE crawler = 'home'")
            .query(Long::class.java)
            .single()
        assertThat(count).isZero()
    }
}
