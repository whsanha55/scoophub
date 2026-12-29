package com.scoophub.suto

import com.scoophub.TestcontainersConfiguration
import com.scoophub.global.auth.JwtService
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.contains
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
class SutoActionApiTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
) {
    private val fixtures = SutoTestFixtures(jdbcClient)
    private val superBearer by lazy { "Bearer ${jwtService.create("admin@test.com", true)}" }
    private val userBearer by lazy { "Bearer ${jwtService.create("user@test.com", false)}" }
    private val now = Instant.now()

    @BeforeEach
    fun setUp() = fixtures.clean()

    @AfterEach
    fun tearDown() = fixtures.clean()

    @Test
    fun `행동 기록은 오너만 본다`() {
        listOf(URL, "$URL/summary", "$URL/events").forEach { url ->
            mockMvc.get(url).andExpect { status { isUnauthorized() } }
            mockMvc.get(url) { header("Authorization", userBearer) }.andExpect { status { isForbidden() } }
            mockMvc.get(url) { header("Authorization", superBearer) }.andExpect { status { isOk() } }
        }
    }

    @Test
    fun `행동한 시각 최신부터 주고 항목·플랫폼·타입·결과·기간으로 거른다`() {
        // given: 늦게 넣었지만 먼저 한 행동(id 순서와 시각 순서가 다름), 장부에 없는 링크
        val item = fixtures.saveItem("suto", "1", title = "커피 이벤트")
        fixtures.saveAction("comment", ago(1), item, detail = """{"text":"좋아요"}""")
        fixtures.saveAction("follow", ago(2), item, result = "already")
        fixtures.saveAction("submit", ago(30), platform = "form")

        // when / then
        owner("").andExpect {
            jsonPath("$.data[*].action") { value(contains("comment", "follow", "submit")) }
            jsonPath("$.data[0].item_title") { value("커피 이벤트") }
            jsonPath("$.data[0].detail.text") { value("좋아요") }
            jsonPath("$.data[2].item_id") { value(null) }
        }
        owner("?itemId=$item").andExpect { jsonPath("$.data[*].action") { value(contains("comment", "follow")) } }
        owner("?platform=form").andExpect { jsonPath("$.data[*].action") { value(contains("submit")) } }
        owner("?action=follow").andExpect { jsonPath("$.data[*].action") { value(contains("follow")) } }
        owner("?result=ok").andExpect { jsonPath("$.data[*].action") { value(contains("comment", "submit")) } }
        owner("?hours=24").andExpect { jsonPath("$.data[*].action") { value(contains("comment", "follow")) } }
        owner("?hours=0").andExpect { status { isBadRequest() } }
    }

    @Test
    fun `50건씩 이어 받으면 같은 시각이어도 빠지거나 겹치지 않는다`() {
        // given
        val ids = (1..60).map { fixtures.saveAction("open", now) }

        // when
        val first = idsOf("")
        val second = idsOf("?before=${first.last()}")

        // then
        assertThat(first).hasSize(50)
        assertThat(first + second).containsExactlyElementsOf(ids.reversed())
    }

    @Test
    fun `요약은 타입 목록과 최근 24시간 건수를 준다`() {
        // given
        repeat(2) { fixtures.saveAction("follow", ago(3)) }
        fixtures.saveAction("follow", ago(3), result = "already")
        fixtures.saveAction("follow", ago(25))

        // when / then
        mockMvc.get("$URL/summary") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.types.length()") { value(12) }
            jsonPath("$.data.types[1].title") { value("팔로우") }
            jsonPath("$.data.platforms") { value(contains("instagram")) }
            jsonPath("$.data.counts[*].result") { value(contains("already", "ok")) }
            jsonPath("$.data.counts[*].count") { value(contains(1, 2)) }
        }
    }

    @Test
    fun `이벤트별은 응모완료 시각으로 날짜를 나누고 기록 없는 완료 건도 준다`() {
        // given: 기록을 시작한 뒤에만 완료 건을 센다
        val applied = saveLedger("1", "응모완료", ago(2))
        fixtures.saveAction("open", ago(3), applied.toLong())
        fixtures.saveAction("submit", ago(2), applied.toLong(), platform = "form")
        val missing = saveLedger("2", "응모완료", ago(1), by = "오너")
        val stopped = saveLedger("3", "버림", ago(90))
        fixtures.saveAction("follow", ago(100), stopped.toLong(), result = "fail")
        saveLedger("4", "응모완료", ago(200))
        fixtures.saveItem("suto", "5")
        fixtures.saveAction("open", ago(1))

        // when / then
        owner("/events").andExpect {
            jsonPath("$.data.events[*].item_id") { value(contains(missing, applied, stopped)) }
            jsonPath("$.data.events[*].completed") { value(contains(true, true, false)) }
            jsonPath("$.data.events[0].actions.length()") { value(0) }
            jsonPath("$.data.events[0].applied_by") { value("오너") }
            jsonPath("$.data.events[1].actions[*].action") { value(contains("open", "submit")) }
            jsonPath("$.data.events[1].day") { value(ago(2).atZone(SEOUL).toLocalDate().toString()) }
            jsonPath("$.data.total") { value(2) }
            jsonPath("$.data.platforms[*].platform") { value(contains("form", "instagram")) }
            jsonPath("$.data.platforms[*].count") { value(contains(1, 1)) }
        }
        owner("/events?platform=form").andExpect {
            jsonPath("$.data.events.length()") { value(1) }
            jsonPath("$.data.total") { value(2) }
        }
        owner("/events?hours=24").andExpect { jsonPath("$.data.events.length()") { value(2) } }
        owner("/events?hours=0").andExpect { status { isBadRequest() } }
        // 장부 항목에는 행동 수가 붙는다
        mockMvc.get("/api/suto/owner/boards/suto/items?q=1") { header("Authorization", superBearer) }
            .andExpect { jsonPath("$.data.items[0].action_count") { value(2) } }
    }

    @Test
    fun `이벤트별은 날짜를 쪼개지 않고 3일치씩 이어 받는다`() {
        // given: 하루에 2건씩 5일
        (0L..4L).forEach { d ->
            repeat(2) { n -> fixtures.saveAction("open", ago(24 * d), fixtures.saveItem("suto", "$d-$n")) }
        }
        val day = { d: Long -> ago(24 * d).atZone(SEOUL).toLocalDate() }

        // when / then
        owner("/events").andExpect { jsonPath("$.data.events.length()") { value(6) } }
        owner("/events?before=${day(2)}").andExpect {
            jsonPath("$.data.events[*].day") { value(contains("${day(3)}", "${day(3)}", "${day(4)}", "${day(4)}")) }
        }
    }

    @Test
    fun `자동화 롤은 넣고 읽을 수만 있다`() {
        val can = { privilege: String ->
            jdbcClient.sql("SELECT has_table_privilege('suto_writer', 'suto_action', :p)")
                .param("p", privilege).query(Boolean::class.java).single()
        }
        assertThat(listOf("SELECT", "INSERT").all(can)).isTrue()
        assertThat(listOf("UPDATE", "DELETE").none(can)).isTrue()
    }

    private fun saveLedger(extKey: String, status: String, at: Instant, by: String = "봇"): Int {
        val led = """{"status":"$status","at":"${LED_AT.format(at.atZone(SEOUL))}","by":"$by"}"""
        return fixtures.saveItem("suto", extKey, data = """{"status":"$status","led":$led}""").toInt()
    }

    private fun ago(hours: Long) = now - Duration.ofHours(hours)

    private fun owner(query: String) = mockMvc.get(URL + query) { header("Authorization", superBearer) }

    private fun idsOf(query: String): List<Long> {
        val body = owner(query).andReturn().response.contentAsString
        return Regex(""""id":(\d+)""").findAll(body).map { it.groupValues[1].toLong() }.toList()
    }

    companion object {
        private const val URL = "/api/suto/owner/actions"
        private val SEOUL = ZoneId.of("Asia/Seoul")
        private val LED_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
    }
}
