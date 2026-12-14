package com.scoophub.home

import com.jayway.jsonpath.JsonPath
import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoRouteNotFoundException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoCarPrediction
import com.scoophub.external.kakao.dto.KakaoPlace
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.global.auth.JwtService
import com.scoophub.home.vo.HomeKst
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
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
import org.springframework.test.web.servlet.MockMvcResultMatchersDsl
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.patch
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.request
import org.springframework.transaction.support.TransactionTemplate

/** /api/home API — 인증·요청 검증·응답 형태. 시계는 고정하지 않는다(JWT 검증은 실제 시계를 본다) */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeControllerTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
    transactionTemplate: TransactionTemplate,
    private val clock: MutableClock,
) {
    @MockkBean
    private lateinit var localClient: KakaoLocalClient

    @MockkBean
    private lateinit var transitClient: KakaoTransitClient

    @MockkBean
    private lateinit var naviClient: KakaoNaviClient

    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)
    private val superBearer = "Bearer ${jwtService.create("admin@test.com", true)}"
    private val userBearer = "Bearer ${jwtService.create("user@test.com", false)}"
    private val auth = "Authorization"

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        every {
            transitClient.route(any(), any(), any(), any(), any(), any())
        } returns
            KakaoTransitRoute(22, 1250, 1, 12300, "버스 1회(도보 4분)", "https://map.kakao.com/link/by/traffic/sample", "BUS")
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns
            KakaoCarPrediction(24, 15400, 0, "15.4km, 유료도로 없음")
    }

    private fun jsonPost(path: String, body: String) = mockMvc.post(path) {
        header(auth, superBearer)
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    private fun jsonPatch(path: String, body: String) = mockMvc.patch(path) {
        header(auth, superBearer)
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    private fun createNote(body: String = """{"title": "2026년 겨울 이사"}"""): Long =
        idOf(jsonPost("/api/home/notes", body))

    private fun createDestination(noteId: Long, body: String): Long =
        idOf(jsonPost("/api/home/notes/$noteId/destinations", body))

    private fun createCandidate(noteId: Long, body: String): Long =
        idOf(jsonPost("/api/home/notes/$noteId/candidates", body))

    private fun idOf(result: ResultActionsDsl): Long {
        val response = result.andReturn().response
        assertThat(response.status).isEqualTo(200)
        return JsonPath.parse(response.contentAsString).read("$.data.id", Long::class.java)
    }

    private val destinationBody =
        """{"name": "회사", "place_name": "판교테크노밸리", "address": "경기 성남시 분당구 판교역로 166", "lat": 37.3948, "lng": 127.1116, "arrive_time": "08:30"}"""

    private val candidateBody =
        """{"name": "판교 백현동 아파트", "kind": "APARTMENT", "lat": 37.4012, "lng": 127.1082, "deposit_wan": 30000, "rent_wan": 0}"""

    private fun MockMvcResultMatchersDsl.detail(text: String) = jsonPath("$.detail") { value(text) }

    // ── 인증 ──────────────────────────────────────────────────────────────

    @Test
    fun `모든 엔드포인트는 토큰 없이는 401, super 가 아닌 사용자는 403`() {
        // given
        val endpoints = listOf(
            "GET" to "/api/home/places?query=aa",
            "GET" to "/api/home/notes",
            "POST" to "/api/home/notes",
            "GET" to "/api/home/notes/1",
            "PATCH" to "/api/home/notes/1",
            "DELETE" to "/api/home/notes/1",
            "POST" to "/api/home/notes/1/destinations",
            "PATCH" to "/api/home/notes/1/destinations/1",
            "DELETE" to "/api/home/notes/1/destinations/1",
            "POST" to "/api/home/notes/1/candidates",
            "PATCH" to "/api/home/notes/1/candidates/1",
            "DELETE" to "/api/home/notes/1/candidates/1",
            "GET" to "/api/home/notes/1/stats",
            "POST" to "/api/home/notes/1/measure-now",
        )

        // when / then
        endpoints.forEach { (method, path) ->
            mockMvc.request(HttpMethod.valueOf(method), path) {
                contentType = MediaType.APPLICATION_JSON
                content = """{"title": "x"}"""
            }.andExpect { status { isUnauthorized() } }
            mockMvc.request(HttpMethod.valueOf(method), path) {
                header(auth, userBearer)
                contentType = MediaType.APPLICATION_JSON
                content = """{"title": "x"}"""
            }.andExpect { status { isForbidden() } }
        }
    }

    // ── 장소 검색 ─────────────────────────────────────────────────────────

    @Test
    fun `장소 검색은 카카오 로컬 결과를 이름·주소·좌표로 돌려준다`() {
        // given
        every { localClient.searchPlaces("판교테크노밸리") } returns listOf(
            KakaoPlace(
                placeName = "판교테크노밸리",
                addressName = "경기 성남시 분당구 삼평동 681",
                roadAddressName = "경기 성남시 분당구 판교역로 146",
                categoryName = "기관,단체 > 기업",
                categoryGroupName = null,
                phone = "031-000-0000",
                lng = 127.1095,
                lat = 37.4012,
            ),
        )

        // when / then
        mockMvc.get("/api/home/places") {
            header(auth, superBearer)
            queryParam("query", "판교테크노밸리")
        }.andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(1) }
            jsonPath("$.data[0].place_name") { value("판교테크노밸리") }
            jsonPath("$.data[0].address_name") { value("경기 성남시 분당구 삼평동 681") }
            jsonPath("$.data[0].road_address_name") { value("경기 성남시 분당구 판교역로 146") }
            jsonPath("$.data[0].category_name") { value("기관,단체 > 기업") }
            jsonPath("$.data[0].category_group_name") { doesNotExist() }
            jsonPath("$.data[0].phone") { value("031-000-0000") }
            jsonPath("$.data[0].lat") { value(37.4012) }
            jsonPath("$.data[0].lng") { value(127.1095) }
        }
    }

    @Test
    fun `검색어가 비었거나 2자 미만이면 400`() {
        // when / then
        mockMvc.get("/api/home/places") {
            header(auth, superBearer)
            queryParam("query", "  ")
        }.andExpect {
            status { isBadRequest() }
            detail("검색어는 2자 이상 입력해주세요")
        }
        mockMvc.get("/api/home/places") {
            header(auth, superBearer)
            queryParam("query", "강")
        }.andExpect {
            status { isBadRequest() }
            detail("검색어는 2자 이상 입력해주세요")
        }
    }

    @Test
    fun `카카오 장소 검색이 실패하면 502`() {
        // given
        every { localClient.searchPlaces("판교역") } throws KakaoApiException(429, "HTTP 429")

        // when / then
        mockMvc.get("/api/home/places") {
            header(auth, superBearer)
            queryParam("query", "판교역")
        }.andExpect {
            status { isBadGateway() }
            detail("장소 검색에 실패했습니다")
        }
    }

    // ── 노트 ──────────────────────────────────────────────────────────────

    @Test
    fun `노트를 만들면 기본값을 채운 노트를 돌려준다`() {
        // when / then — 보낸 키(유류비)만 바뀌고 나머지 설정은 기본값이다
        jsonPost(
            "/api/home/notes",
            """{"title": "2026년 겨울 이사", "weight_time": 0.5, "weight_cost": 0.3, "weight_home": 0.2, "budget_monthly_wan": 150, "settings": {"fuel_price": 2000}}""",
        ).andExpect {
            status { isOk() }
            jsonPath("$.success") { value(true) }
            jsonPath("$.data.id") { isNumber() }
            jsonPath("$.data.title") { value("2026년 겨울 이사") }
            jsonPath("$.data.weight_time") { value(0.5) }
            jsonPath("$.data.weight_cost") { value(0.3) }
            jsonPath("$.data.weight_home") { value(0.2) }
            jsonPath("$.data.budget_monthly_wan") { value(150) }
            jsonPath("$.data.settings.fuel_efficiency") { value(12.0) }
            jsonPath("$.data.settings.fuel_price") { value(2000) }
            jsonPath("$.data.settings.conversion_rate") { value(4.5) }
            jsonPath("$.data.last_opened_at") { doesNotExist() }
            jsonPath("$.data.destination_count") { value(0) }
            jsonPath("$.data.candidate_count") { value(0) }
            jsonPath("$.meta.requested_at") { exists() }
        }
    }

    @Test
    fun `노트 목록은 최신 순에 목적지·후보지 수를 함께 준다`() {
        // given
        val older = createNote("""{"title": "옛 노트"}""")
        val newer = createNote("""{"title": "새 노트"}""")
        createDestination(older, destinationBody)
        createCandidate(older, candidateBody)

        // when / then
        mockMvc.get("/api/home/notes") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(2) }
            jsonPath("$.data[0].id") { value(newer) }
            jsonPath("$.data[0].title") { value("새 노트") }
            jsonPath("$.data[0].destination_count") { value(0) }
            jsonPath("$.data[1].id") { value(older) }
            jsonPath("$.data[1].destination_count") { value(1) }
            jsonPath("$.data[1].candidate_count") { value(1) }
        }
    }

    @Test
    fun `노트 상세는 노트와 목적지·후보지·구간 통계를 주고 last_opened_at 을 채운다`() {
        // given
        val noteId = createNote()
        createDestination(noteId, destinationBody)
        createCandidate(noteId, candidateBody)

        // when / then
        mockMvc.get("/api/home/notes/$noteId") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.note.id") { value(noteId) }
            jsonPath("$.data.note.last_opened_at") { exists() }
            jsonPath("$.data.destinations.length()") { value(1) }
            jsonPath("$.data.candidates.length()") { value(1) }
            jsonPath("$.data.stats.length()") { value(1) }
            jsonPath("$.data.stats[0].mode") { value("TRANSIT") }
            jsonPath("$.data.stats[0].sample_count") { value(0) }
        }
    }

    @Test
    fun `노트 PATCH 는 보낸 필드만 바꾼다`() {
        // given
        val noteId =
            createNote(
                """{"title": "원래 제목", "weight_time": 0.5, "weight_cost": 0.3, "weight_home": 0.2, "budget_monthly_wan": 150}""",
            )

        // when / then
        jsonPatch("/api/home/notes/$noteId", """{"title": "바꾼 제목", "budget_monthly_wan": 200}""").andExpect {
            status { isOk() }
            jsonPath("$.data.title") { value("바꾼 제목") }
            jsonPath("$.data.budget_monthly_wan") { value(200) }
            jsonPath("$.data.weight_time") { value(0.5) }
        }
        jsonPatch("/api/home/notes/$noteId", """{"settings": {"conversion_rate": 5.0}}""").andExpect {
            status { isOk() }
            jsonPath("$.data.settings.conversion_rate") { value(5.0) }
            jsonPath("$.data.settings.fuel_efficiency") { value(12.0) }
        }
    }

    @Test
    fun `노트를 지우면 삭제된 id 를 돌려주고 다시 보면 404`() {
        // given
        val noteId = createNote()

        // when / then
        mockMvc.delete("/api/home/notes/$noteId") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.deleted") { value(noteId) }
        }
        mockMvc.get("/api/home/notes/$noteId") { header(auth, superBearer) }.andExpect {
            status { isNotFound() }
            detail("노트를 찾을 수 없습니다")
        }
    }

    @Test
    fun `노트 요청 검증 — 제목·가중치·예산·설정`() {
        // when / then
        jsonPost("/api/home/notes", """{"title": "  "}""").andExpect {
            status { isBadRequest() }
            detail("제목은 1~100자로 입력해주세요")
        }
        jsonPost("/api/home/notes", """{"title": "A", "weight_time": 1.5}""").andExpect {
            status { isBadRequest() }
            detail("가중치는 0~1 사이의 값이어야 합니다")
        }
        jsonPost("/api/home/notes", """{"title": "A", "budget_monthly_wan": -1}""").andExpect {
            status { isBadRequest() }
            detail("값은 0 이상이어야 합니다")
        }
        jsonPost("/api/home/notes", """{"title": "A", "settings": {"fuel_efficiency": 0}}""").andExpect {
            status { isBadRequest() }
            detail("연비는 0보다 커야 합니다")
        }
        // 본문이 JSON 이 아니면 400 (요청을 읽지 못한다)
        jsonPost("/api/home/notes", """{"title": """"").andExpect { status { isBadRequest() } }
    }

    // ── 목적지 ────────────────────────────────────────────────────────────

    @Test
    fun `목적지를 등록하면 기본값을 채운 목적지를 돌려준다`() {
        // given
        val noteId = createNote()

        // when / then
        jsonPost("/api/home/notes/$noteId/destinations", destinationBody).andExpect {
            status { isOk() }
            jsonPath("$.data.id") { isNumber() }
            jsonPath("$.data.note_id") { value(noteId) }
            jsonPath("$.data.name") { value("회사") }
            jsonPath("$.data.place_name") { value("판교테크노밸리") }
            jsonPath("$.data.address") { value("경기 성남시 분당구 판교역로 166") }
            jsonPath("$.data.lat") { value(37.3948) }
            jsonPath("$.data.lng") { value(127.1116) }
            jsonPath("$.data.visits_per_week") { value(5) }
            jsonPath("$.data.arrive_time") { value("08:30") }
            jsonPath("$.data.max_minutes") { doesNotExist() }
            jsonPath("$.data.mode") { value("TRANSIT") }
            jsonPath("$.data.parking_won") { doesNotExist() }
            jsonPath("$.data.enabled") { value(true) }
            jsonPath("$.data.sort_order") { value(0) }
        }
    }

    @Test
    fun `목적지 PATCH 는 보낸 필드만, DELETE 는 삭제된 id 를 돌려준다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationBody)

        // when / then
        jsonPatch(
            "/api/home/notes/$noteId/destinations/$destinationId",
            """{"visits_per_week": 3, "max_minutes": 60}""",
        ).andExpect {
            status { isOk() }
            jsonPath("$.data.name") { value("회사") }
            jsonPath("$.data.visits_per_week") { value(3) }
            jsonPath("$.data.max_minutes") { value(60) }
        }
        mockMvc.delete("/api/home/notes/$noteId/destinations/$destinationId") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.deleted") { value(destinationId) }
        }
        mockMvc.get("/api/home/notes/$noteId") { header(auth, superBearer) }.andExpect {
            jsonPath("$.data.destinations.length()") { value(0) }
        }
    }

    @Test
    fun `목적지 요청 검증 — 좌표·도착 시각·수단`() {
        // given
        val noteId = createNote()

        // when / then
        jsonPost(
            "/api/home/notes/$noteId/destinations",
            """{"name": "회사", "lat": 32.9, "lng": 127.1, "arrive_time": "08:30"}""",
        ).andExpect {
            status { isBadRequest() }
            detail("위도는 33~39 사이여야 합니다")
        }
        jsonPost("/api/home/notes/$noteId/destinations", """{"name": "회사", "lat": 37.4, "lng": 127.1}""").andExpect {
            status { isBadRequest() }
            detail("도착 시각을 입력해주세요")
        }
        jsonPost(
            "/api/home/notes/$noteId/destinations",
            """{"name": "회사", "lat": 37.4, "lng": 127.1, "arrive_time": "08:30", "mode": "WALK"}""",
        ).andExpect {
            status { isBadRequest() }
            detail("이동 수단은 TRANSIT 또는 CAR 이어야 합니다")
        }
        jsonPost(
            "/api/home/notes/$noteId/destinations",
            """{"name": "회사", "lat": 37.4, "lng": 127.1, "arrive_time": "8시 반"}""",
        ).andExpect {
            status { isBadRequest() }
        }
    }

    @Test
    fun `없는 노트의 목적지·후보지는 404`() {
        // when / then
        jsonPost("/api/home/notes/999/destinations", destinationBody).andExpect {
            status { isNotFound() }
            detail("노트를 찾을 수 없습니다")
        }
        mockMvc.get("/api/home/notes/999/stats") { header(auth, superBearer) }.andExpect {
            status { isNotFound() }
            detail("노트를 찾을 수 없습니다")
        }
        jsonPost("/api/home/notes/999/measure-now", "").andExpect {
            status { isNotFound() }
            detail("노트를 찾을 수 없습니다")
        }
        val noteId = createNote()
        jsonPatch("/api/home/notes/$noteId/destinations/999", """{"name": "x"}""").andExpect {
            status { isNotFound() }
            detail("목적지를 찾을 수 없습니다")
        }
        mockMvc.delete("/api/home/notes/$noteId/candidates/999") { header(auth, superBearer) }.andExpect {
            status { isNotFound() }
            detail("후보지를 찾을 수 없습니다")
        }
    }

    // ── 후보지 ────────────────────────────────────────────────────────────

    @Test
    fun `후보지를 등록하면 기본값을 채운 후보지를 돌려준다`() {
        // given
        val noteId = createNote()

        // when / then
        jsonPost("/api/home/notes/$noteId/candidates", candidateBody).andExpect {
            status { isOk() }
            jsonPath("$.data.id") { isNumber() }
            jsonPath("$.data.note_id") { value(noteId) }
            jsonPath("$.data.name") { value("판교 백현동 아파트") }
            jsonPath("$.data.kind") { value("APARTMENT") }
            jsonPath("$.data.place_name") { value("") }
            jsonPath("$.data.address") { value("") }
            jsonPath("$.data.deposit_wan") { value(30000) }
            jsonPath("$.data.rent_wan") { value(0) }
            jsonPath("$.data.fee_wan") { value(0) }
            jsonPath("$.data.home_score") { doesNotExist() }
            jsonPath("$.data.memo") { value("") }
            jsonPath("$.data.sort_order") { value(0) }
        }
    }

    @Test
    fun `후보지 PATCH 는 보낸 필드만 바꾼다`() {
        // given
        val noteId = createNote()
        val candidateId = createCandidate(noteId, candidateBody)

        // when / then
        jsonPatch(
            "/api/home/notes/$noteId/candidates/$candidateId",
            """{"memo": "남향", "fee_wan": 15, "home_score": 4.0}""",
        ).andExpect {
            status { isOk() }
            jsonPath("$.data.name") { value("판교 백현동 아파트") }
            jsonPath("$.data.memo") { value("남향") }
            jsonPath("$.data.fee_wan") { value(15) }
            jsonPath("$.data.home_score") { value(4.0) }
        }
    }

    @Test
    fun `후보지 요청 검증 — 종류 코드·점수·금액`() {
        // given
        val noteId = createNote()

        // when / then — 종류는 코드여야 한다(해석 못 하는 값은 400)
        jsonPost(
            "/api/home/notes/$noteId/candidates",
            """{"name": "후보", "kind": "별관", "lat": 37.4, "lng": 127.1, "deposit_wan": 0, "rent_wan": 0}""",
        ).andExpect {
            status { isBadRequest() }
        }
        jsonPost(
            "/api/home/notes/$noteId/candidates",
            """{"name": "후보", "kind": "TOWN", "lat": 37.4, "lng": 127.1, "deposit_wan": 0, "rent_wan": 0, "home_score": 5.5}""",
        ).andExpect {
            status { isBadRequest() }
            detail("주거 점수는 0~5 사이여야 합니다")
        }
        jsonPost(
            "/api/home/notes/$noteId/candidates",
            """{"name": "후보", "kind": "TOWN", "lat": 37.4, "lng": 127.1, "deposit_wan": -1, "rent_wan": 0}""",
        ).andExpect {
            status { isBadRequest() }
            detail("값은 0 이상이어야 합니다")
        }
    }

    // ── 통계·지금 측정 ────────────────────────────────────────────────────

    @Test
    fun `지금 측정은 대중교통 구간을 재고 통계는 임시값으로 보여준다`() {
        // given — 표본이 없는 노트
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationBody)
        val candidateId = createCandidate(noteId, candidateBody)

        // when
        mockMvc.post("/api/home/notes/$noteId/measure-now") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.requested") { value(1) }
            jsonPath("$.data.succeeded") { value(1) }
            jsonPath("$.data.failed.length()") { value(0) }
        }

        // then — 통상 시간은 아직 없고(NOW 는 계산에 안 들어간다) 임시값·요약·링크가 보인다
        mockMvc.get("/api/home/notes/$noteId/stats") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(1) }
            jsonPath("$.data[0].candidate_id") { value(candidateId) }
            jsonPath("$.data[0].destination_id") { value(destinationId) }
            jsonPath("$.data[0].mode") { value("TRANSIT") }
            jsonPath("$.data[0].minutes") { doesNotExist() }
            jsonPath("$.data[0].error_minutes") { doesNotExist() }
            jsonPath("$.data[0].sample_count") { value(0) }
            jsonPath("$.data[0].confidence") { doesNotExist() }
            jsonPath("$.data[0].arrival_over") { value(false) }
            jsonPath("$.data[0].fare_won") { doesNotExist() }
            jsonPath("$.data[0].summary") { doesNotExist() }
            jsonPath("$.data[0].landing_url") { doesNotExist() }
            jsonPath("$.data[0].temp_minutes") { value(22) }
            jsonPath("$.data[0].temp_fare_won") { value(1250) }
            jsonPath("$.data[0].temp_summary") { value("버스 1회(도보 4분)") }
            jsonPath("$.data[0].temp_landing_url") { value("https://map.kakao.com/link/by/traffic/sample") }
            jsonPath("$.data[0].temp_measured_at") { exists() }
            jsonPath("$.data[0].prediction") { doesNotExist() }
        }
    }

    @Test
    fun `측정에 실패한 구간은 이유와 함께 돌려주고 통계는 비어 있다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationBody)
        val candidateId = createCandidate(noteId, candidateBody)
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } throws
            KakaoRouteNotFoundException("대중교통 경로 없음")

        // when
        mockMvc.post("/api/home/notes/$noteId/measure-now") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.requested") { value(1) }
            jsonPath("$.data.succeeded") { value(0) }
            jsonPath("$.data.failed.length()") { value(1) }
            jsonPath("$.data.failed[0].candidate_id") { value(candidateId) }
            jsonPath("$.data.failed[0].destination_id") { value(destinationId) }
            jsonPath("$.data.failed[0].reason") { value("경로 없음") }
        }

        // then — 값이 하나도 없는 구간(순위 보류)
        mockMvc.get("/api/home/notes/$noteId/stats") { header(auth, superBearer) }.andExpect {
            jsonPath("$.data[0].temp_minutes") { doesNotExist() }
            jsonPath("$.data[0].confidence") { doesNotExist() }
        }
    }

    @Test
    fun `자차 구간의 통계는 최신 예측을 보여준다`() {
        // given
        val noteId = createNote()
        createDestination(
            noteId,
            """{"name": "회사", "lat": 37.3948, "lng": 127.1116, "arrive_time": "08:30", "mode": "CAR", "parking_won": 3000}""",
        )
        createCandidate(noteId, candidateBody)

        // when
        mockMvc.post("/api/home/notes/$noteId/measure-now") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.requested") { value(1) }
            jsonPath("$.data.succeeded") { value(1) }
        }

        // then — 예측 24분 · 15.4km: 유류비 round(15.4÷12×1750)=2246
        mockMvc.get("/api/home/notes/$noteId/stats") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data[0].mode") { value("CAR") }
            jsonPath("$.data[0].sample_count") { value(0) }
            jsonPath("$.data[0].minutes") { doesNotExist() }
            jsonPath("$.data[0].prediction.minutes") { value(24) }
            jsonPath("$.data[0].prediction.distance_m") { value(15400) }
            jsonPath("$.data[0].prediction.fare_won") { value(2246) }
            jsonPath("$.data[0].prediction.summary") { value("15.4km, 유료도로 없음 · 5일 예측 중앙값") }
            jsonPath("$.data[0].prediction.measured_at") { exists() }
            jsonPath("$.data[0].prediction.measured_date") { exists() }
        }
    }

    @Test
    fun `예측이 없는 자차 구간은 prediction 이 비어 있다`() {
        // given
        val noteId = createNote()
        createDestination(
            noteId,
            """{"name": "회사", "lat": 37.3948, "lng": 127.1116, "arrive_time": "08:30", "mode": "CAR"}""",
        )
        createCandidate(noteId, candidateBody)
        jdbcClient.sql("DELETE FROM home_leg_sample").update()

        // when / then
        mockMvc.get("/api/home/notes/$noteId/stats") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data[0].mode") { value("CAR") }
            jsonPath("$.data[0].prediction") { doesNotExist() }
        }
    }

    @Test
    fun `출근 슬롯 표본이 쌓이면 통상 시간·오차·신뢰도를 준다`() {
        // given — 후보지 등록 때 지금 측정은 하지 않으므로 출근 슬롯 표본만 있다
        val noteId = createNote()
        val candidateId = createCandidate(noteId, candidateBody)
        val destinationId = createDestination(noteId, destinationBody)
        val today = HomeKst.today(clock)
        fixtures.insertSample(
            candidateId,
            destinationId,
            slot = "0730",
            date = today,
            minutes = 22,
            summary = "07:30 경로",
        )
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = today.minusDays(1), minutes = 23)
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = today.minusDays(2), minutes = 24)

        // when / then — 중앙값 23, 오차 (24−22)÷2=1 → 최소 ±2, 표본 3개(측정 중). 가장 최근 표본의 요약
        mockMvc.get("/api/home/notes/$noteId/stats") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data[0].minutes") { value(23.0) }
            jsonPath("$.data[0].error_minutes") { value(2) }
            jsonPath("$.data[0].sample_count") { value(3) }
            jsonPath("$.data[0].confidence") { value("MEASURING") }
            jsonPath("$.data[0].min_minutes") { value(22) }
            jsonPath("$.data[0].max_minutes") { value(24) }
            jsonPath("$.data[0].arrival_over") { value(false) }
            jsonPath("$.data[0].summary") { value("07:30 경로") }
        }
    }

    @Test
    fun `꺼진 목적지의 구간은 통계에 나오지 않는다`() {
        // given
        val noteId = createNote()
        createDestination(noteId, destinationBody)
        createDestination(
            noteId,
            """{"name": "꺼진 곳", "lat": 37.3948, "lng": 127.1116, "arrive_time": "08:30", "enabled": false}""",
        )
        createCandidate(noteId, candidateBody)

        // when / then
        mockMvc.get("/api/home/notes/$noteId/stats") { header(auth, superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(1) }
        }
        assertThat(fixtures.countDestinations()).isEqualTo(2)
    }
}
