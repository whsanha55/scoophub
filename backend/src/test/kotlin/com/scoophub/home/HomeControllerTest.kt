package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoPlace
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.global.auth.JwtService
import com.scoophub.home.service.HomeSubwayGraph
import com.scoophub.home.service.HomeSubwayGraphLoader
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
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.request
import tools.jackson.databind.json.JsonMapper
import java.time.Duration
import java.time.Instant

/** /api/home API — 인증·요청 검증·응답 형태. 시간표 계산은 [HomeTimetableTest] 가 본다 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
class HomeControllerTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
    private val jsonMapper: JsonMapper,
) {
    @MockkBean
    private lateinit var localClient: KakaoLocalClient

    /** 지하철 데이터가 없는 서버 — 시간표는 카카오를 부르기 전에 503 이다 */
    @MockkBean
    private lateinit var graphLoader: HomeSubwayGraphLoader

    @MockkBean
    private lateinit var transitClient: KakaoTransitClient

    private val superBearer = "Bearer ${jwtService.create("admin@test.com", true)}"
    private val userBearer = "Bearer ${jwtService.create("user@test.com", false)}"
    private val auth = "Authorization"

    private fun MockMvcResultMatchersDsl.detail(text: String) = jsonPath("$.detail") { value(text) }

    private fun point(name: String = "집") = """{"name": "$name", "lat": 37.5, "lng": 127.0}"""

    private fun timetable(body: String) = mockMvc.post("/api/home/timetable") {
        header(auth, superBearer)
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    private fun estimate(body: String) = mockMvc.post("/api/home/timetable/estimate") {
        header(auth, superBearer)
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    private fun usageCount(kind: String): Int? =
        jdbcClient.sql("SELECT call_count FROM home_api_usage WHERE api_kind = :kind")
            .param("kind", kind)
            .query(Int::class.java)
            .optional()
            .orElse(null)

    @BeforeEach
    fun cleanUsage() {
        jdbcClient.sql("DELETE FROM home_api_usage").update()
    }

    @Test
    fun `모든 엔드포인트는 토큰 없이는 401, super 가 아닌 사용자는 403`() {
        // given
        val endpoints = listOf("GET" to "/api/home/places?query=aa", "POST" to "/api/home/timetable")
        val body = """{"pins": [${point()}], "destinations": [${point()}]}"""

        // when / then
        endpoints.forEach { (method, path) ->
            mockMvc.request(HttpMethod.valueOf(method), path) {
                contentType = MediaType.APPLICATION_JSON
                content = body
            }.andExpect { status { isUnauthorized() } }
            mockMvc.request(HttpMethod.valueOf(method), path) {
                header(auth, userBearer)
                contentType = MediaType.APPLICATION_JSON
                content = body
            }.andExpect { status { isForbidden() } }
        }
    }

    @Test
    fun `노트 API 는 없다`() {
        mockMvc.get("/api/home/notes") { header(auth, superBearer) }.andExpect { status { isNotFound() } }
    }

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

    @Test
    fun `핀·목적지가 비었거나 10개를 넘거나 이름·좌표가 잘못되면 400`() {
        // given
        val eleven = (1..11).joinToString(",") { point("집 $it") }
        val bodies = listOf(
            """{"pins": [], "destinations": [${point()}]}""",
            """{"pins": [${point()}], "destinations": []}""",
            """{"pins": [$eleven], "destinations": [${point()}]}""",
            """{"pins": [${point()}], "destinations": [$eleven]}""",
            """{"pins": [${point(" ")}], "destinations": [${point()}]}""",
            """{"pins": [${point("가".repeat(51))}], "destinations": [${point()}]}""",
            """{"pins": [{"name": "집", "lat": 91, "lng": 127.0}], "destinations": [${point()}]}""",
            """{"pins": [{"name": "집", "lat": 37.5}], "destinations": [${point()}]}""",
            """{"destinations": [${point()}]}""",
        )

        // when / then
        bodies.forEach { body -> timetable(body).andExpect { status { isBadRequest() } } }
    }

    @Test
    fun `지하철 데이터가 없으면 503`() {
        // given
        every { graphLoader.graph() } returns HomeSubwayGraph(emptyList(), emptyList(), emptyList())

        // when / then — 핀·목적지 10개씩은 받는다
        val ten = (1..10).joinToString(",") { point("곳 $it") }
        timetable("""{"pins": [$ten], "destinations": [$ten]}""").andExpect {
            status { isServiceUnavailable() }
            detail("지하철 데이터가 없습니다")
        }
    }

    private val estimateBody = """{"pin": ${point()}, "destination": ${point("회사")}}"""

    @Test
    fun `대중교통 추정은 토큰 없이는 401, super 가 아닌 사용자는 403`() {
        // when / then — 인증에 막힌 요청은 카카오를 부르지 않으므로 사용량도 세지 않는다
        mockMvc.post("/api/home/timetable/estimate") {
            contentType = MediaType.APPLICATION_JSON
            content = estimateBody
        }.andExpect { status { isUnauthorized() } }
        mockMvc.post("/api/home/timetable/estimate") {
            header(auth, userBearer)
            contentType = MediaType.APPLICATION_JSON
            content = estimateBody
        }.andExpect { status { isForbidden() } }
        assertThat(usageCount("TRANSIT")).isNull()
    }

    @Test
    fun `대중교통 추정 요청은 점이 비었거나 한국 밖 좌표·잘못된 이름이면 400`() {
        // given
        val bodies = listOf(
            """{"destination": ${point("회사")}}""",
            """{"pin": ${point()}}""",
            """{"pin": {"name": "집", "lat": 39.1, "lng": 127.0}, "destination": ${point("회사")}}""",
            """{"pin": {"name": "집", "lat": 32.9, "lng": 127.0}, "destination": ${point("회사")}}""",
            """{"pin": {"name": "집", "lat": 37.5, "lng": 123.9}, "destination": ${point("회사")}}""",
            """{"pin": {"name": "집", "lat": 37.5, "lng": 133.1}, "destination": ${point("회사")}}""",
            """{"pin": ${point(" ")}, "destination": ${point("회사")}}""",
            """{"pin": ${point()}, "destination": ${point("가".repeat(51))}}""",
        )

        // when / then — 검증에 막힌 요청은 사용량을 세지 않는다
        bodies.forEach { body -> estimate(body).andExpect { status { isBadRequest() } } }
        assertThat(usageCount("TRANSIT")).isNull()
    }

    @Test
    fun `대중교통 추정은 가장 빠른 경로를 분·탑승 구간 수·조회 시각(KST)으로 돌려준다`() {
        // given — 1,380초 → 23분
        every { transitClient.fastestRoute(127.0, 37.5, 127.0, 37.5) } returns KakaoTransitRoute(1380, 1)
        val before = Instant.now()

        // when
        val response = estimate(estimateBody).andExpect {
            status { isOk() }
            jsonPath("$.success") { value(true) }
            jsonPath("$.data.minutes") { value(23) }
            jsonPath("$.data.transit_sections") { value(1) }
            jsonPath("$.data.method") { value("transit") }
        }.andReturn().response

        // then — 조회 시각은 KST 오프셋이 붙은 ISO-8601이고 지금이다. 사용량은 1건이다
        val queriedAt = jsonMapper.readTree(response.getContentAsString()).at("/data/queried_at").asString()
        assertThat(queriedAt).matches("""\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00""")
        assertThat(Duration.between(before, Instant.parse(queriedAt)).abs()).isLessThan(Duration.ofMinutes(1))
        assertThat(usageCount("TRANSIT")).isEqualTo(1)
    }

    @Test
    fun `시간표 요청의 좌표도 한국 밖이면 400`() {
        // when / then — 지도에서 한국 밖 점을 받지 않으므로 API 도 같은 범위로 막는다
        timetable("""{"pins": [{"name": "집", "lat": 40.0, "lng": 127.0}], "destinations": [${point()}]}""").andExpect {
            status { isBadRequest() }
        }
        timetable("""{"pins": [{"name": "집", "lat": 37.5, "lng": 134.0}], "destinations": [${point()}]}""").andExpect {
            status { isBadRequest() }
        }
    }
}
