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
import java.time.LocalDateTime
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
    }

    @Test
    fun `기간은 한국 날짜로 나누고 양 끝 날을 포함한다`() {
        // given: 한국 날짜로 28일 끝, 29일 처음과 끝, 30일 처음
        fixtures.saveAction("open", kst("2026-12-28T23:59:59"))
        fixtures.saveAction("follow", kst("2026-12-29T00:00:00"))
        fixtures.saveAction("comment", kst("2026-12-29T23:59:59"))
        fixtures.saveAction("submit", kst("2026-12-30T00:00:00"))

        // when / then
        val actions = { query: String, expected: Array<String> ->
            owner(query).andExpect { jsonPath("$.data[*].action") { value(contains(*expected)) } }
        }
        actions("?from=2026-12-29&to=2026-12-29", arrayOf("comment", "follow"))
        actions("?from=2026-12-29&to=2026-12-30", arrayOf("submit", "comment", "follow"))
        actions("?to=2026-12-28", arrayOf("open"))
        actions("?from=2026-12-30", arrayOf("submit"))
        owner("/summary?from=2026-12-29&to=2026-12-29").andExpect {
            jsonPath("$.data.counts[*].action") { value(contains("comment", "follow")) }
        }
        owner("?from=yesterday").andExpect { status { isBadRequest() } }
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
    fun `요약은 타입 목록과 행동 건수를 준다`() {
        // given
        repeat(2) { fixtures.saveAction("follow", ago(3)) }
        fixtures.saveAction("follow", ago(3), result = "already")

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
        // given: 응모완료 뒤에 한 행동은 날짜를 바꾸지 않는다. 기록을 시작하기 전에 응모한 건(old)도 센다
        val old = saveLedger("1", "응모완료", kst("2026-12-28T23:59:00"), platform = "유튜브")
        val applied = saveLedger("2", "응모완료", kst("2026-12-29T00:00:00"))
        fixtures.saveAction("open", kst("2026-12-28T23:50:00"), applied.toLong())
        fixtures.saveAction("submit", kst("2026-12-30T10:00:00"), applied.toLong(), platform = "form")
        val missing = saveLedger("3", "응모완료", kst("2026-12-29T23:59:00"), by = "오너", platform = null)
        val stopped = saveLedger("4", "버림", kst("2026-12-20T10:00:00"))
        fixtures.saveAction("follow", kst("2026-12-29T12:00:00"), stopped.toLong(), result = "fail")
        fixtures.saveItem("suto", "5")
        fixtures.saveAction("open", kst("2026-12-29T12:00:00"))

        // when / then: 건수는 응모완료만, 이벤트마다 장부의 플랫폼에 한 번
        owner("/events?from=2026-12-29&to=2026-12-29").andExpect {
            jsonPath("$.data.events[*].item_id") { value(contains(missing, stopped, applied)) }
            jsonPath("$.data.events[*].completed") { value(contains(true, false, true)) }
            jsonPath("$.data.events[*].platform") { value(contains("기타", "인스타그램", "인스타그램")) }
            jsonPath("$.data.events[0].actions.length()") { value(0) }
            jsonPath("$.data.events[0].applied_by") { value("오너") }
            jsonPath("$.data.events[2].actions[*].action") { value(contains("open", "submit")) }
            jsonPath("$.data.events[2].day") { value("2026-12-29") }
            jsonPath("$.data.total") { value(2) }
            jsonPath("$.data.platforms[*].platform") { value(contains("기타", "인스타그램")) }
            jsonPath("$.data.platforms[*].count") { value(contains(1, 1)) }
        }
        owner("/events").andExpect {
            jsonPath("$.data.events[*].item_id") { value(contains(missing, stopped, applied, old)) }
            jsonPath("$.data.total") { value(3) }
        }
        // 플랫폼으로 걸러도 건수는 기간 전체
        owner("/events?platform=유튜브").andExpect {
            jsonPath("$.data.events[*].item_id") { value(contains(old)) }
            jsonPath("$.data.total") { value(3) }
        }
        owner("/events?from=2026-12-30&to=2026-12-30").andExpect { jsonPath("$.data.events.length()") { value(0) } }
        // 장부 항목에는 행동 수가 붙는다
        mockMvc.get("/api/suto/owner/boards/suto/items?q=2") { header("Authorization", superBearer) }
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

    private fun saveLedger(
        extKey: String,
        status: String,
        at: Instant,
        by: String = "봇",
        platform: String? = "인스타그램",
    ): Int {
        val led = """{"status":"$status","at":"${LED_AT.format(at.atZone(SEOUL))}","by":"$by"}"""
        val where = platform?.let { """"platform":"$it",""" }.orEmpty()
        return fixtures.saveItem("suto", extKey, data = """{"status":"$status",$where"led":$led}""").toInt()
    }

    private fun kst(at: String): Instant = LocalDateTime.parse(at).atZone(SEOUL).toInstant()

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
