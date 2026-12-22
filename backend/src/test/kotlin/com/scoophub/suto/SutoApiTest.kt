package com.scoophub.suto

import com.scoophub.TestcontainersConfiguration
import com.scoophub.global.auth.JwtService
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.contains
import org.hamcrest.Matchers.containsInAnyOrder
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.patch
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import java.time.Clock
import java.time.LocalDate
import java.time.ZoneId

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
class SutoApiTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
    private val clock: Clock,
) {
    private val fixtures = SutoTestFixtures(jdbcClient)
    private val superBearer by lazy { "Bearer ${jwtService.create("admin@test.com", true)}" }
    private val userBearer by lazy { "Bearer ${jwtService.create("user@test.com", false)}" }
    private val today by lazy { LocalDate.now(clock.withZone(ZoneId.of("Asia/Seoul"))) }

    @BeforeEach
    fun setUp() = fixtures.clean()

    @Test
    fun `비로그인 사용자에게는 공개 보드 4개만 보이고 응모 장부는 404 다`() {
        mockMvc.get("/api/suto/boards").andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(4) }
            jsonPath("$.data[*].board") { value(contains("date", "travel", "line2", "housing")) }
        }
        mockMvc.get("/api/suto/boards/suto/items").andExpect {
            status { isNotFound() }
            jsonPath("$.detail") { value("보드를 찾을 수 없습니다") }
        }
    }

    @Test
    fun `비로그인 항목 조회에는 상태값과 비공개 설정이 없다`() {
        // given
        val id = fixtures.saveItem("line2", "a", data = """{"place": "잠실"}""")
        fixtures.saveMark(id, "가볼래")
        fixtures.saveSetting("line2", "seen_upto", "\"2026-12-01\"", isPublic = false)
        fixtures.saveSetting("line2", "fields", "{}", isPublic = true)

        // when / then
        mockMvc.get("/api/suto/boards/line2/items").andExpect {
            status { isOk() }
            jsonPath("$.data.items[0].data.place") { value("잠실") }
            jsonPath("$.data.items[0].mark") { doesNotExist() }
            jsonPath("$.data.settings.fields") { exists() }
            jsonPath("$.data.settings.seen_upto") { doesNotExist() }
        }
        mockMvc.get("/api/suto/owner/boards/line2/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.items[0].mark.status") { value("가볼래") }
            jsonPath("$.data.settings.seen_upto") { value("2026-12-01") }
        }
    }

    @Test
    fun `오너 입력(가능 일정·장부 요청·봤음 시점·캘린더 요청)은 비공개로 저장돼 공개 조회에 안 보인다`() {
        // given: 화면이 보내는 그대로(isPublic 없이) 저장
        val id = fixtures.saveItem("date", "d", data = """{"rush": "2026-12-20 10:00"}""")
        val avail = """{"week": ["19:00","19:00","19:00","19:00","19:00","00:00",""], "exc": {"2026-12-24": ""}}"""
        val at = "2026-12-18T01:00:00Z"
        val req = """{"tag_off": {"v": true, "at": "$at"}, "ig_next": {"v": 1797562800, "at": "$at"}}"""
        val settings = listOf(
            Triple("date", "avail", avail),
            Triple("suto", "req", req),
            Triple("line2", "seen_upto", "\"2026-12-18\""),
        )
        settings.forEach { (board, key, value) ->
            mockMvc.put("/api/suto/owner/boards/$board/settings/$key") {
                header("Authorization", superBearer)
                contentType = MediaType.APPLICATION_JSON
                content = """{"value": $value}"""
            }.andExpect { jsonPath("$.data.is_public") { value(false) } }
        }
        mockMvc.put("/api/suto/owner/items/$id/mark") {
            header("Authorization", superBearer)
            contentType = MediaType.APPLICATION_JSON
            content = """{"status": null, "data": {"calReq": true}}"""
        }.andExpect { jsonPath("$.data.data.calReq") { value(true) } }

        // when / then
        mockMvc.get("/api/suto/boards/date/items").andExpect {
            jsonPath("$.data.settings.avail") { doesNotExist() }
            jsonPath("$.data.items[0].mark") { doesNotExist() }
        }
        mockMvc.get("/api/suto/boards/line2/items").andExpect {
            jsonPath("$.data.settings.seen_upto") { doesNotExist() }
        }
        mockMvc.get("/api/suto/boards/suto/items").andExpect { status { isNotFound() } }
        mockMvc.get("/api/suto/owner/boards/date/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.settings.avail.exc['2026-12-24']") { value("") }
            jsonPath("$.data.items[0].mark.data.calReq") { value(true) }
        }
        mockMvc.get("/api/suto/owner/boards/suto/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.settings.req.ig_next.v") { value(1797562800) }
        }
    }

    @Test
    fun `공개 조회에서는 오너 성격 data 키(데이트 cal, 청약 ok)를 빼고 오너 조회에는 남긴다`() {
        // given
        fixtures.saveItem("date", "d", data = """{"benefit": "무료", "cal": "12/20 캘린더 등록"}""")
        fixtures.saveItem("housing", "apt:1", category = "apt", data = """{"addr": "서울", "ok": true}""")

        // when / then
        mockMvc.get("/api/suto/boards/date/items").andExpect {
            jsonPath("$.data.items[0].data.benefit") { value("무료") }
            jsonPath("$.data.items[0].data.cal") { doesNotExist() }
        }
        mockMvc.get("/api/suto/boards/housing/items").andExpect {
            jsonPath("$.data.items[0].data.addr") { value("서울") }
            jsonPath("$.data.items[0].data.ok") { doesNotExist() }
        }
        mockMvc.get("/api/suto/owner/boards/date/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.items[0].data.cal") { value("12/20 캘린더 등록") }
        }
        mockMvc.get("/api/suto/owner/boards/housing/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.items[0].data.ok") { value(true) }
        }
    }

    @Test
    fun `숨긴 보드와 만료·삭제된 항목은 공개 조회에서 빠진다`() {
        // given
        fixtures.saveItem("line2", "expired", endDate = today.minusDays(1))
        fixtures.saveItem("line2", "today", endDate = today)
        jdbcClient.sql("UPDATE suto_board SET hidden = TRUE WHERE board = 'date'").update()

        // when / then
        mockMvc.get("/api/suto/boards/line2/items").andExpect {
            jsonPath("$.data.items[*].ext_key") { value(contains("today")) }
        }
        mockMvc.get("/api/suto/boards/date/items").andExpect { status { isNotFound() } }
    }

    @Test
    fun `오너 API 는 비로그인 401, 일반 사용자 403`() {
        mockMvc.get("/api/suto/owner/boards").andExpect { status { isUnauthorized() } }
        mockMvc.get("/api/suto/owner/boards/suto/items") {
            header("Authorization", userBearer)
        }.andExpect { status { isForbidden() } }
        mockMvc.patch("/api/suto/owner/items/1") {
            contentType = MediaType.APPLICATION_JSON
            content = "{}"
        }.andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `오너는 응모 장부와 마지막 반영 이후 오류를 본다`() {
        // given
        fixtures.saveItem("suto", "100", data = """{"status": "넘김"}""")
        jdbcClient.sql(
            "INSERT INTO suto_board_error (board, message, occurred_at) VALUES ('suto', 'old', NOW() - INTERVAL '2 hours')",
        ).update()
        jdbcClient.sql("UPDATE suto_board SET updated_at = NOW() - INTERVAL '1 hour' WHERE board = 'suto'").update()
        jdbcClient.sql("INSERT INTO suto_board_error (board, source, message) VALUES ('suto', 'ego', 'new')").update()

        // when / then
        mockMvc.get("/api/suto/owner/boards/suto/items") { header("Authorization", superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.items[0].ext_key") { value("100") }
        }
        mockMvc.get("/api/suto/owner/boards/suto/errors") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data[*].message") { value(contains("new")) }
        }
        mockMvc.get("/api/suto/owner/boards") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.length()") { value(5) }
            jsonPath("$.data[0].error_count") { value(1) }
        }
    }

    @Test
    fun `응모 장부는 기본으로 오너 할 일만 내리고 led 는 sync 만 남긴다`() {
        // given
        val led = """{"sync": "2026-12-18T01:00:00Z", "box": 2, "log": "긴 기록"}"""
        fixtures.saveItem("suto", "todo", data = """{"status": "넘김", "end": "${today.plusDays(1)}", "led": $led}""")
        fixtures.saveItem("suto", "done", data = """{"status": "응모완료"}""")

        // when / then
        mockMvc.get("/api/suto/owner/boards/suto/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.view") { value("todo") }
            jsonPath("$.data.items[*].ext_key") { value(contains("todo")) }
            jsonPath("$.data.items[0].data.led.sync") { value("2026-12-18T01:00:00Z") }
            jsonPath("$.data.items[0].data.led.box") { doesNotExist() }
        }
    }

    @Test
    fun `응모 장부는 검색이 상태 칩보다, 상태 칩이 보기보다 먼저다`() {
        // given
        fixtures.saveItem("suto", "todo", title = "커피 이벤트", data = """{"status": "넘김"}""")
        fixtures.saveItem("suto", "done", data = """{"status": "응모완료", "host": "커피하우스"}""")
        fixtures.saveItem("suto", "lost", data = """{"status": "낙첨"}""")

        // when / then
        mockMvc.get("/api/suto/owner/boards/suto/items") {
            header("Authorization", superBearer)
            param("view", "lost")
        }.andExpect { jsonPath("$.data.items[*].ext_key") { value(contains("lost")) } }
        mockMvc.get("/api/suto/owner/boards/suto/items") {
            header("Authorization", superBearer)
            param("view", "lost")
            param("status", "응모완료,넘김")
        }.andExpect {
            jsonPath("$.data.view") { doesNotExist() }
            jsonPath("$.data.items[*].ext_key") { value(containsInAnyOrder("todo", "done")) }
        }
        mockMvc.get("/api/suto/owner/boards/suto/items") {
            header("Authorization", superBearer)
            param("status", "낙첨")
            param("q", "커피")
        }.andExpect { jsonPath("$.data.items[*].ext_key") { value(containsInAnyOrder("todo", "done")) } }
    }

    @Test
    fun `응모 장부 요약은 보기·상태 칩 건수와 응모 수를 장부 전체로 센다`() {
        // given: 마감 지난 넘김은 할 일이 아니고, 마감 지난 후보·버림과 오너가 버린 건은 장부에서 숨는다
        val yesterday = today.minusDays(1)
        fixtures.saveItem("suto", "todo", data = """{"status": "넘김", "end": "${today.plusDays(1)}"}""")
        fixtures.saveItem("suto", "late", data = """{"status": "넘김", "end": "$yesterday"}""")
        fixtures.saveItem("suto", "cand", data = """{"status": "후보", "end": "$yesterday"}""")
        fixtures.saveItem("suto", "drop", data = """{"status": "버림", "end": "$today", "what": "버림(앱 설치 필요)"}""")
        fixtures.saveItem("suto", "drop-late", data = """{"status": "버림", "end": "$yesterday"}""")
        fixtures.saveItem("suto", "drop-owner", data = """{"status": "버림", "end": "$today", "what": "버림(오너 안 함)"}""")
        fixtures.saveItem(
            "suto",
            "ask",
            data = """{"status": "확인 필요", "at": "$today 10:00", "win": {"state": "당첨 확인 요청"}}""",
        )
        fixtures.saveItem("suto", "done", data = """{"status": "응모완료", "at": "${today.minusDays(3)} 09:00"}""")

        // when / then
        mockMvc.get("/api/suto/owner/boards/suto/summary") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.views[0].key") { value("todo") }
            jsonPath("$.data.views[0].count") { value(1) }
            jsonPath("$.data.views[?(@.key == 'wonask')].count") { value(contains(1)) }
            jsonPath("$.data.views[?(@.key == 'cand')].count") { value(contains(0)) }
            jsonPath("$.data.views[?(@.key == 'drop')].count") { value(contains(1)) }
            jsonPath("$.data.views[?(@.key == 'all')].count") { value(contains(4)) }
            jsonPath("$.data.views[?(@.key == 'etc')]") { isEmpty() }
            jsonPath("$.data.statuses[?(@.key == '버림')].count") { value(contains(1)) }
            jsonPath("$.data.statuses[?(@.key == '넘김')].count") { value(contains(2)) }
            jsonPath("$.data.stats[*].label") { value(contains("응모 오늘", "7일", "전체")) }
            jsonPath("$.data.stats[*].value") { value(contains("1", "2", "2")) }
        }
    }

    @Test
    fun `데이트는 표시 안 한 것이 기본 보기이고 공개 조회는 전체 하나다`() {
        // given
        fixtures.saveItem("date", "plain")
        fixtures.saveMark(fixtures.saveItem("date", "liked", data = """{"visitEnd": "2020-01-01"}"""), "관심")

        // when / then
        mockMvc.get("/api/suto/owner/boards/date/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.view") { value("unmarked") }
            jsonPath("$.data.items[*].ext_key") { value(contains("plain")) }
        }
        mockMvc.get("/api/suto/owner/boards/date/items") {
            header("Authorization", superBearer)
            param("view", "관심")
        }.andExpect { jsonPath("$.data.items[*].ext_key") { value(contains("liked")) } }
        mockMvc.get("/api/suto/owner/boards/date/summary") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.views[0].key") { value("unmarked") }
            jsonPath("$.data.views[0].count") { value(1) }
            jsonPath("$.data.views[?(@.key == 'all')].count") { value(contains(2)) }
            jsonPath("$.data.views[?(@.key == 'all')].live_count") { value(contains(1)) }
            jsonPath("$.data.stats[?(@.label == '관심·신청')].value") { value(contains("1")) }
        }
        mockMvc.get("/api/suto/boards/date/summary").andExpect {
            jsonPath("$.data.views[*].key") { value(contains("all")) }
            jsonPath("$.data.views[0].count") { value(2) }
            jsonPath("$.data.stats[?(@.label == '관심·신청')]") { isEmpty() }
        }
        mockMvc.get("/api/suto/boards/date/items").andExpect { jsonPath("$.data.items.length()") { value(2) } }
    }

    @Test
    fun `없는 보기는 400`() {
        mockMvc.get("/api/suto/owner/boards/suto/items") {
            header("Authorization", superBearer)
            param("view", "unmarked")
        }.andExpect { status { isBadRequest() } }
        mockMvc.get("/api/suto/boards/date/items") { param("view", "관심") }.andExpect { status { isBadRequest() } }
    }

    @Test
    fun `오너가 웹에서 바꾼 항목은 바뀐 키만 suto_item_history 에 남는다`() {
        // given
        val id = fixtures.saveItem("date", "d", title = "전시", data = """{"place": "성수", "comp": 1.5}""")

        // when
        mockMvc.patch("/api/suto/owner/items/$id") {
            header("Authorization", superBearer)
            contentType = MediaType.APPLICATION_JSON
            content = """{"title": "전시 2", "data": {"place": "한남"}}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.data.title") { value("전시 2") }
            jsonPath("$.data.data.place") { value("한남") }
            jsonPath("$.data.data.comp") { value(1.5) }
        }

        // then
        val history = fixtures.historyOf(id).single()
        assertThat(history["before"]).isEqualTo("""{"place": "성수", "_title": "전시"}""")
        assertThat(history["after"]).isEqualTo("""{"place": "한남", "_title": "전시 2"}""")
    }

    @Test
    fun `오너가 웹에서 바꾼 설정은 suto_setting_history 에 before after 로 남는다`() {
        // given
        fixtures.saveSetting("travel", "base", """{"flight": 300000, "room": 100000}""", isPublic = true)

        // when
        mockMvc.put("/api/suto/owner/boards/travel/settings/base") {
            header("Authorization", superBearer)
            contentType = MediaType.APPLICATION_JSON
            content = """{"value": {"flight": 350000, "room": 100000}}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.data.value.flight") { value(350000) }
            jsonPath("$.data.is_public") { value(true) }
        }

        // then
        val history = fixtures.settingHistoryOf("travel", "base").last()
        assertThat(history["before"]).isEqualTo("""{"room": 100000, "flight": 300000}""")
        assertThat(history["after"]).isEqualTo("""{"room": 100000, "flight": 350000}""")
    }

    @Test
    fun `응모 장부 표시는 처리 요청이 되고 같은 상태로 메모만 바꾸면 요청 시각이 그대로다`() {
        // given
        val id = fixtures.saveItem("suto", "100")
        val putMark = { body: String ->
            mockMvc.put("/api/suto/owner/items/$id/mark") {
                header("Authorization", superBearer)
                contentType = MediaType.APPLICATION_JSON
                content = body
            }
        }
        putMark("""{"status": "did"}""").andExpect {
            status { isOk() }
            jsonPath("$.data.req_state") { value("대기") }
        }
        val markedAt = jdbcClient.sql("SELECT marked_at::text FROM suto_item_mark WHERE item_id = :id").param("id", id)
            .query(String::class.java).single()

        // when
        putMark("""{"status": "did", "memo": "확인", "data": {"calReq": true}}""").andExpect {
            jsonPath("$.data.memo") { value("확인") }
            jsonPath("$.data.data.calReq") { value(true) }
        }

        // then
        assertThat(
            jdbcClient.sql(
                "SELECT marked_at::text FROM suto_item_mark WHERE item_id = :id",
            ).param("id", id).query(String::class.java).single(),
        ).isEqualTo(markedAt)
    }

    @Test
    fun `오너는 항목 변경 이력을 최신부터 보고 자동화와 오너를 구분한다`() {
        // given — 자동화가 상태를 바꾸고, 오너가 웹에서 봇이 해 줘
        val id = fixtures.saveItem("suto", "100", data = """{"status": "넘김"}""")
        jdbcClient.sql("""UPDATE suto_item SET data = data || '{"status": "후보"}' WHERE id = :id""")
            .param("id", id).update()
        jdbcClient.sql("UPDATE suto_item_history SET changed_by = 'suto_writer' WHERE item_id = :id")
            .param("id", id).update()
        mockMvc.put("/api/suto/owner/items/$id/mark") {
            header("Authorization", superBearer)
            contentType = MediaType.APPLICATION_JSON
            content = """{"status": "bot"}"""
        }.andExpect { status { isOk() } }

        // when / then
        mockMvc.get("/api/suto/owner/items/$id/history") { header("Authorization", superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(2) }
            jsonPath("$.data[0].by") { value("owner") }
            jsonPath("$.data[0].after._mark.status") { value("bot") }
            jsonPath("$.data[0].after._mark.req_state") { value("대기") }
            jsonPath("$.data[1].by") { value("auto") }
            jsonPath("$.data[1].before.status") { value("넘김") }
            jsonPath("$.data[1].after.status") { value("후보") }
        }
    }

    @Test
    fun `항목 이력은 오너만 보고 없는 항목은 404`() {
        val id = fixtures.saveItem("suto", "100")
        mockMvc.get("/api/suto/owner/items/$id/history").andExpect { status { isUnauthorized() } }
        mockMvc.get("/api/suto/owner/items/$id/history") { header("Authorization", userBearer) }
            .andExpect { status { isForbidden() } }
        mockMvc.get("/api/suto/owner/items/${id + 1}/history") { header("Authorization", superBearer) }
            .andExpect { status { isNotFound() } }
    }

    @Test
    fun `응모 장부 오너 판정은 data owner 와 화면 상태를 바꾸고 미정은 봇 판정을 지운다`() {
        // given
        val id = fixtures.saveItem(
            "suto",
            "100",
            data = """{"status": "낙첨", "win": {"state": "낙첨", "why": "명단에 없음"}}""",
        )
        val putVerdict = { itemId: Long, body: String ->
            mockMvc.put("/api/suto/owner/items/$itemId/verdict") {
                header("Authorization", superBearer)
                contentType = MediaType.APPLICATION_JSON
                content = body
            }
        }

        // when, then
        putVerdict(id, """{"win": "당첨", "why": " DM 안내 ", "due": "12/20 18시까지"}""").andExpect {
            status { isOk() }
            jsonPath("$.data.data.status") { value("당첨") }
            jsonPath("$.data.data.owner.win") { value("당첨") }
            jsonPath("$.data.data.owner.why") { value("DM 안내") }
            jsonPath("$.data.data.owner.due") { value("12/20 18시까지") }
            jsonPath("$.data.data.owner.at") {
                value(org.hamcrest.Matchers.matchesPattern("""\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"""))
            }
            jsonPath("$.data.data.win.state") { value("낙첨") }
        }
        putVerdict(id, """{"win": "미정"}""").andExpect {
            jsonPath("$.data.data.status") { value("응모완료") }
            jsonPath("$.data.data.owner.win") { value("미정") }
            jsonPath("$.data.data.owner.why") { value("") }
            jsonPath("$.data.data.win") { doesNotExist() }
        }
        assertThat(fixtures.historyOf(id)).hasSize(2)
        putVerdict(id, """{"win": "몰라"}""").andExpect { status { isBadRequest() } }
        putVerdict(fixtures.saveItem("suto", "101", data = """{"status": "넘김"}"""), """{"win": "당첨"}""").andExpect {
            status { isBadRequest() }
            jsonPath("$.detail") { value("응모한 건만 판정할 수 있습니다") }
        }
        putVerdict(fixtures.saveItem("travel", "p|2027-01-01"), """{"win": "당첨"}""").andExpect {
            status { isBadRequest() }
        }
    }

    @Test
    fun `보드에 없는 상태값은 400`() {
        val id = fixtures.saveItem("travel", "p|2027-01-01")

        mockMvc.put("/api/suto/owner/items/$id/mark") {
            header("Authorization", superBearer)
            contentType = MediaType.APPLICATION_JSON
            content = """{"status": "did"}"""
        }.andExpect {
            status { isBadRequest() }
            jsonPath("$.detail") { value("상태는 관심, 예약함, 패스 중 하나여야 합니다") }
        }
    }

    @Test
    fun `웹에서 넣은 항목은 수동 항목이고 같은 키는 409, 삭제하면 공개 조회에서 빠진다`() {
        // given
        val create = {
            mockMvc.post("/api/suto/owner/boards/line2/items") {
                header("Authorization", superBearer)
                contentType = MediaType.APPLICATION_JSON
                content = """{"ext_key": "mn-1", "title": "직접", "data": {"place": "홍대"}}"""
            }
        }
        val id = create().andExpect {
            status { isOk() }
            jsonPath("$.data.is_manual") { value(true) }
        }.andReturn().response.contentAsString.let { Regex("\"id\":(\\d+)").find(it)!!.groupValues[1] }
        create().andExpect {
            status { isConflict() }
            jsonPath("$.detail") { value("이미 있는 키(ext_key)입니다") }
        }

        // when
        mockMvc.delete("/api/suto/owner/items/$id") { header("Authorization", superBearer) }
            .andExpect { status { isOk() } }

        // then
        mockMvc.get("/api/suto/boards/line2/items").andExpect { jsonPath("$.data.items.length()") { value(0) } }
        assertThat(jdbcClient.sql("SELECT COUNT(*) FROM suto_item").query(Long::class.java).single()).isEqualTo(1)
    }

    @Test
    fun `여행은 기준가 안의 출발만 상품당 5번째로 싼 가격 이하 전부를 돌려준다`() {
        // given — suto-event boards/travel.json 규칙대로 kind 는 category 컬럼, price1·days 는 data.
        // 299000 3개·319000 6개·349000 3개 → 5번째 가격 319000 이하 9개(동점 모두). 1월만 거르면 319000 6개
        fixtures.saveSetting("travel", "base", """{"flight": 300000, "room": 100000}""", isPublic = true)
        val deps = listOf(
            "2026-12-20" to 299000, "2027-01-03" to 319000, "2027-01-14" to 319000, "2027-01-23" to 319000,
            "2027-01-10" to 319000, "2027-01-27" to 319000, "2027-01-17" to 349000, "2026-12-28" to 299000,
            "2027-01-15" to 349000, "2027-01-09" to 319000, "2026-12-31" to 349000, "2026-12-26" to 299000,
        )
        deps.forEach { (dep, price) ->
            fixtures.saveItem(
                "travel",
                "p1|$dep",
                startDate = LocalDate.parse(dep),
                data = """{"price1": $price, "days": 3}""",
                category = "에어텔",
            )
        }
        // 2박3일 상한 = 30만 + 10만 ÷ 2 × 2박 = 40만 → 41만은 빠진다(가장 싸지 않아도 빠지는지 보려고 같은 주에 둠)
        fixtures.saveItem(
            "travel",
            "p2|2027-01-05",
            startDate = LocalDate.parse("2027-01-05"),
            data = """{"price1": 410000, "days": 3}""",
            category = "에어텔",
        )
        fixtures.saveItem(
            "travel",
            "p3|2027-01-05",
            startDate = LocalDate.parse("2027-01-05"),
            data = """{"price1": 310000, "days": 3}""",
            category = "항공권",
        )

        // when / then
        mockMvc.get("/api/suto/boards/travel/items").andExpect {
            status { isOk() }
            jsonPath("$.data.items[?(@.ext_key =~ /p1.*/)].start_date") {
                value(
                    contains(
                        "2026-12-20", "2026-12-26", "2026-12-28", "2027-01-03", "2027-01-09",
                        "2027-01-10", "2027-01-14", "2027-01-23", "2027-01-27",
                    ),
                )
            }
            jsonPath("$.data.items[?(@.ext_key =~ /p2.*/)]") { isEmpty() }
            jsonPath("$.data.items[?(@.ext_key =~ /p3.*/)]") { isEmpty() }
        }
        mockMvc.get("/api/suto/boards/travel/items?month=2027-01").andExpect {
            jsonPath("$.data.items[*].start_date") {
                value(contains("2027-01-03", "2027-01-09", "2027-01-10", "2027-01-14", "2027-01-23", "2027-01-27"))
            }
        }
    }

    @Test
    fun `웹에서 지운 키를 다시 추가하면 그 항목이 되살아난다`() {
        // given
        val id = fixtures.saveItem("line2", "mn-1", data = """{"memo": "옛"}""")
        jdbcClient.sql("UPDATE suto_item SET removed_at = NOW() WHERE id = :id").param("id", id).update()

        // when
        mockMvc.post("/api/suto/owner/boards/line2/items") {
            header("Authorization", superBearer)
            contentType = MediaType.APPLICATION_JSON
            content = """{"ext_key": "mn-1", "title": "다시", "data": {"place": "홍대"}}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.data.id") { value(id) }
            jsonPath("$.data.title") { value("다시") }
            jsonPath("$.data.is_manual") { value(true) }
            jsonPath("$.data.data.memo") { value("옛") }
            jsonPath("$.data.data.place") { value("홍대") }
        }

        // then
        mockMvc.get("/api/suto/boards/line2/items").andExpect { jsonPath("$.data.items.length()") { value(1) } }
    }

    @Test
    fun `여행 보드에 직접 넣은 가격 없는 항목은 기준가·5개 선택에서 빠지지 않는다`() {
        // given
        fixtures.saveSetting("travel", "base", """{"flight": 300000, "room": 100000}""", isPublic = true)
        fixtures.saveItem("travel", "mn-1", title = "직접 넣은 특가")

        // when / then
        mockMvc.get("/api/suto/owner/boards/travel/items") { header("Authorization", superBearer) }.andExpect {
            jsonPath("$.data.items[*].ext_key") { value(contains("mn-1")) }
        }
    }

    @Test
    fun `비공개로 저장한 여행 기준가도 공개 조회의 상한으로 쓰고 설정 값은 내리지 않는다`() {
        // given
        fixtures.saveSetting("travel", "base", """{"flight": 300000, "room": 100000}""", isPublic = false)
        fixtures.saveItem(
            "travel",
            "p|2027-01-05",
            startDate = LocalDate.parse("2027-01-05"),
            data = """{"price1": 410000, "days": 3}""",
        )

        // when / then
        mockMvc.get("/api/suto/boards/travel/items").andExpect {
            jsonPath("$.data.items.length()") { value(0) }
            jsonPath("$.data.settings.base") { doesNotExist() }
        }
    }
}
