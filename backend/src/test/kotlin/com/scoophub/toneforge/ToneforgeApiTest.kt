package com.scoophub.toneforge

import com.scoophub.TestcontainersConfiguration
import com.scoophub.global.auth.JwtService
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.contains
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.request

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
class ToneforgeApiTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
) {
    private val fixtures = ToneforgeTestFixtures(jdbcClient)
    private val superBearer by lazy { "Bearer ${jwtService.create("admin@test.com", true)}" }
    private val userBearer by lazy { "Bearer ${jwtService.create("user@test.com", false)}" }

    @BeforeEach
    fun setUp() = fixtures.clean()

    private fun call(
        method: HttpMethod,
        path: String,
        body: String? = null,
        bearer: String? = superBearer,
    ): ResultActionsDsl = mockMvc.request(method, "/api/toneforge$path") {
        bearer?.let { header("Authorization", it) }
        body?.let {
            contentType = MediaType.APPLICATION_JSON
            content = it
        }
    }

    private fun answer(roundId: Long, candidateIds: List<Long>, customText: String? = null, memo: String = "") = call(
        HttpMethod.PUT,
        "/rounds/$roundId/answer",
        """{"candidate_ids": $candidateIds, "custom_text": ${customText?.let { "\"$it\"" }}, "memo": "$memo"}""",
    )

    @Test
    fun `모든 API 는 비로그인 401, 관리자가 아니면 403 이다`() {
        val apis = listOf(
            Triple(HttpMethod.GET, "/situations", null),
            Triple(HttpMethod.POST, "/situations", """{"name": "x"}"""),
            Triple(HttpMethod.PATCH, "/situations/1", """{"name": "x"}"""),
            Triple(HttpMethod.GET, "/situations/1/versions", null),
            Triple(HttpMethod.GET, "/rounds", null),
            Triple(HttpMethod.PUT, "/rounds/1/answer", """{"candidate_ids": []}"""),
        )
        apis.forEach { (method, path, body) ->
            call(method, path, body, bearer = null).andExpect { status { isUnauthorized() } }
            call(method, path, body, bearer = userBearer).andExpect { status { isForbidden() } }
        }
    }

    @Test
    fun `후보를 여러 개 고르고 직접 입력을 함께 저장한다`() {
        // given
        val roundId = fixtures.saveRound(fixtures.situationId())
        val ids = fixtures.candidateIds(roundId)

        // when / then
        answer(roundId, listOf(ids[0], ids[2]), customText = "  직접 쓴 글  ", memo = "좋다").andExpect {
            status { isOk() }
            jsonPath("$.data.candidates[*].is_picked") { value(contains(true, false, true, false, false)) }
            jsonPath("$.data.custom_text") { value("직접 쓴 글") }
            jsonPath("$.data.memo") { value("좋다") }
            jsonPath("$.data.answered_at") { isNotEmpty() }
        }
        assertThat(fixtures.pickedPositions(roundId)).containsExactly(1, 3)
    }

    @Test
    fun `하나도 고르지 않고 저장하면 전부 별로로 남고 공백뿐인 직접 입력은 null 이다`() {
        // given
        val situationId = fixtures.situationId()
        val roundId = fixtures.saveRound(situationId)

        // when
        answer(roundId, emptyList(), customText = "   ").andExpect {
            status { isOk() }
            jsonPath("$.data.custom_text") { value(null) }
            jsonPath("$.data.answered_at") { isNotEmpty() }
        }

        // then
        call(HttpMethod.GET, "/situations/$situationId/versions").andExpect {
            jsonPath("$.data[0].rejected_count") { value(1) }
            jsonPath("$.data[0].picked_percent") { value(0) }
        }
    }

    @Test
    fun `답한 카드를 다시 저장하면 통째로 바뀐다`() {
        // given
        val roundId = fixtures.saveRound(fixtures.situationId())
        val ids = fixtures.candidateIds(roundId)
        answer(roundId, listOf(ids[0], ids[1]), customText = "글", memo = "메모")

        // when
        answer(roundId, listOf(ids[4]))

        // then
        assertThat(fixtures.pickedPositions(roundId)).containsExactly(5)
        val round = jdbcClient.sql(
            "SELECT custom_text, memo FROM toneforge_round WHERE id = $roundId",
        ).query().singleRow()
        assertThat(round["custom_text"]).isNull()
        assertThat(round["memo"]).isEqualTo("")
    }

    @Test
    fun `다른 카드의 후보를 보내면 400 이고 아무것도 바뀌지 않는다`() {
        // given
        val roundId = fixtures.saveRound(fixtures.situationId())
        val otherId = fixtures.saveRound(fixtures.situationId())
        val own = fixtures.candidateIds(roundId).first()
        val other = fixtures.candidateIds(otherId).first()

        // when / then
        answer(roundId, listOf(own, other), customText = "글").andExpect {
            status { isBadRequest() }
            jsonPath("$.detail") { value("이 카드의 후보가 아닙니다") }
        }
        assertThat(fixtures.pickedPositions(roundId) + fixtures.pickedPositions(otherId)).isEmpty()
        val round = jdbcClient.sql("SELECT custom_text, answered_at FROM toneforge_round WHERE id = $roundId")
            .query().singleRow()
        assertThat(round.values).containsOnlyNulls()
    }

    @Test
    fun `후보 목록이 빠진 요청은 400, 없는 카드는 404 다`() {
        val roundId = fixtures.saveRound(fixtures.situationId())

        call(HttpMethod.PUT, "/rounds/$roundId/answer", """{"memo": "x"}""").andExpect { status { isBadRequest() } }
        answer(0, emptyList()).andExpect { status { isNotFound() } }
    }

    @Test
    fun `새 버전이 나오면 옛 버전 카드는 체크하기와 남은 카드에서 빠지고 체크한 기록은 남는다`() {
        // given: v1 에 체크한 카드 1장과 남은 카드 1장, v2 에 카드 1장
        val situationId = fixtures.situationId()
        val answered = fixtures.saveRound(situationId)
        answer(answered, fixtures.candidateIds(answered).take(2))
        fixtures.saveRound(situationId)
        fixtures.saveVersion(situationId, 2)
        val current = fixtures.saveRound(situationId, "새 글감")

        // when / then
        call(HttpMethod.GET, "/rounds").andExpect {
            jsonPath("$.data.length()") { value(1) }
            jsonPath("$.data[0].id") { value(current) }
            jsonPath("$.data[0].version_no") { value(2) }
        }
        call(HttpMethod.GET, "/situations").andExpect {
            jsonPath("$.data[0].version_no") { value(2) }
            jsonPath("$.data[0].remaining_count") { value(1) }
            jsonPath("$.data[0].answered_count") { value(1) }
        }
        call(HttpMethod.GET, "/situations/$situationId/versions").andExpect {
            jsonPath("$.data[*].version_no") { value(contains(2, 1)) }
            jsonPath("$.data[*].answered_count") { value(contains(0, 1)) }
            jsonPath("$.data[*].candidate_count") { value(contains(0, 5)) }
            jsonPath("$.data[*].picked_percent") { value(contains(0, 40)) }
        }
    }

    @Test
    fun `버전 숫자는 고른 후보, 직접 입력, 전부 별로를 따로 센다`() {
        // given: 후보 2개, 후보 1개 + 직접 입력, 직접 입력만, 전부 별로, 아직 안 본 카드
        val situationId = fixtures.situationId()
        val rounds = List(5) { fixtures.saveRound(situationId) }
        answer(rounds[0], fixtures.candidateIds(rounds[0]).take(2))
        answer(rounds[1], fixtures.candidateIds(rounds[1]).take(1), customText = "글")
        answer(rounds[2], emptyList(), customText = "글")
        answer(rounds[3], emptyList())

        // when / then
        call(HttpMethod.GET, "/situations/$situationId/versions").andExpect {
            jsonPath("$.data[0].answered_count") { value(4) }
            jsonPath("$.data[0].picked_count") { value(3) }
            jsonPath("$.data[0].candidate_count") { value(20) }
            jsonPath("$.data[0].picked_percent") { value(15) }
            jsonPath("$.data[0].custom_count") { value(2) }
            jsonPath("$.data[0].rejected_count") { value(1) }
        }
    }

    @Test
    fun `카드는 체크한 것 먼저, 남은 것 나중이고 상황으로 거를 수 있다`() {
        // given
        val event = fixtures.situationId()
        val daily = fixtures.situationId("일상 대화")
        val first = fixtures.saveRound(event)
        val second = fixtures.saveRound(daily)
        val third = fixtures.saveRound(event)
        answer(third, emptyList())

        // when / then
        call(HttpMethod.GET, "/rounds").andExpect {
            jsonPath("$.data[*].id") { value(contains(third.toInt(), first.toInt(), second.toInt())) }
            jsonPath("$.data[0].candidates[*].position") { value(contains(1, 2, 3, 4, 5)) }
        }
        call(HttpMethod.GET, "/rounds?situation_id=$daily").andExpect {
            jsonPath("$.data[*].id") { value(contains(second.toInt())) }
            jsonPath("$.data[0].situation_name") { value("일상 대화") }
        }
    }

    @Test
    fun `상황을 추가하면 처음 상황과 같은 본문으로 v1 이 함께 생긴다`() {
        // when
        call(HttpMethod.POST, "/situations", """{"name": " 블로그 후기 ", "description": "체험단"}""").andExpect {
            status { isOk() }
            jsonPath("$.data.name") { value("블로그 후기") }
            jsonPath("$.data.version_no") { value(1) }
            jsonPath("$.data.remaining_count") { value(0) }
        }

        // then
        val versions = jdbcClient.sql("SELECT DISTINCT version_no, body, change_note FROM toneforge_version")
            .query().listOfRows()
        assertThat(versions).hasSize(1)
    }

    @Test
    fun `상황 이름은 비거나 겹칠 수 없고 보낸 값만 바뀐다`() {
        val id = fixtures.situationId("일상 대화")

        call(HttpMethod.POST, "/situations", """{"name": "  "}""").andExpect { status { isBadRequest() } }
        call(HttpMethod.POST, "/situations", """{"name": "이벤트 댓글"}""").andExpect { status { isConflict() } }
        call(HttpMethod.PATCH, "/situations/$id", """{"name": ""}""").andExpect { status { isBadRequest() } }
        call(HttpMethod.PATCH, "/situations/$id", """{"name": "이벤트 댓글"}""").andExpect { status { isConflict() } }
        call(HttpMethod.PATCH, "/situations/0", """{"name": "x"}""").andExpect { status { isNotFound() } }
        call(HttpMethod.GET, "/situations/0/versions").andExpect { status { isNotFound() } }
        call(HttpMethod.PATCH, "/situations/$id", """{"description": "친구와"}""").andExpect {
            status { isOk() }
            jsonPath("$.data.name") { value("일상 대화") }
            jsonPath("$.data.description") { value("친구와") }
        }
        call(HttpMethod.PATCH, "/situations/$id", """{"description": "편하게 주고받는 말"}""")
    }
}
