package com.scoophub.external.kakao

import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.global.config.ScoophubProperties
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.startsWith
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.boot.restclient.test.autoconfigure.RestClientTest
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.header
import org.springframework.test.web.client.match.MockRestRequestMatchers.method
import org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam
import org.springframework.test.web.client.match.MockRestRequestMatchers.queryParamCount
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withServerError
import org.springframework.test.web.client.response.MockRestResponseCreators.withStatus
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess

@RestClientTest(KakaoTransitClient::class)
@EnableConfigurationProperties(ScoophubProperties::class)
@TestPropertySource(properties = ["scoophub.kakao.rest-api-key=test-key"])
@Import(KakaoStubRestClientConfig::class)
class KakaoTransitClientTest @Autowired constructor(
    private val client: KakaoTransitClient,
    private val server: MockRestServiceServer,
) {
    /** 좌표가 관심사인 첫 테스트만 client.route 에 직접 넘긴다. 나머지는 같은 좌표를 짧게 부른다 */
    private fun findRoute(startName: String? = null, endName: String? = null) =
        client.route(126.9413, 37.4826, 126.9816, 37.4745, startName, endName)

    @Test
    fun `출발 도착 좌표와 이름을 보내 시간순이 아닌 경로 중 가장 빠른 것을 고른다`() {
        // given — routes 는 느린 것, 빠른 것, 가장 느린 것 순서다. queryParam 매처는 디코딩하지 않는다
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/routing/publictraffic?")))
            .andExpect(method(HttpMethod.GET))
            .andExpect(header("Authorization", "KakaoAK test-key"))
            .andExpect(queryParam("start_x", "126.9413"))
            .andExpect(queryParam("start_y", "37.4826"))
            .andExpect(queryParam("end_x", "126.9816"))
            .andExpect(queryParam("end_y", "37.4745"))
            .andExpect(queryParam("input_coord", "WGS84"))
            .andExpect(queryParam("output_coord", "WGS84"))
            .andExpect(queryParam("s_name", "%EB%B4%89%EC%B2%9C%EB%8F%99"))
            .andExpect(queryParam("e_name", "%EC%82%AC%EB%8B%B9%EC%97%AD"))
            .andExpect(queryParamCount(8))
            .andRespond(withSuccess(TRANSIT_RESPONSE, MediaType.APPLICATION_JSON))

        // when
        val route = client.route(126.9413, 37.4826, 126.9816, 37.4745, "봉천동", "사당역")

        // then — 두 번째 경로(1,830초 → 31분). 30.5분을 31분으로 반올림한다
        assertThat(route.minutes).isEqualTo(31)
        assertThat(route.fareWon).isEqualTo(1500)
        assertThat(route.transfers).isEqualTo(2)
        assertThat(route.distanceM).isEqualTo(8150)
        assertThat(route.routeType).isEqualTo("BUS_AND_SUBWAY")
        server.verify()
    }

    @Test
    fun `요약은 중복 없는 노선명과 환승 횟수 도보 시간을 담는다`() {
        // given
        server.expectTransit(TRANSIT_RESPONSE)

        // when
        val route = findRoute()

        // then — 관악01 을 두 번 타지만 노선명은 한 번만. 도보 200+130=330초는 6분이다 (구간마다 반올림하면 3+2=5분)
        assertThat(route.summary).isEqualTo("7호선 → 관악01, 환승 2회, 도보 6분")
        server.verify()
    }

    @Test
    fun `요금 환승 거리가 없으면 비우고 요약은 도보 시간만 남긴다`() {
        // given — 걷기만 있는 경로. 선택 필드(fare, transfers, totalDistance)는 응답에 없다
        server.expectTransit(
            """
            {
              "routes": [
                {
                  "properties": {"type": "BUS", "totalTime": 700},
                  "steps": [
                    {"properties": {"type": "WALKING", "duration": 400}},
                    {"properties": {"type": "WALKING", "duration": 300}}
                  ]
                }
              ]
            }
            """.trimIndent(),
        )

        // when
        val route = findRoute()

        // then
        assertThat(route.minutes).isEqualTo(12)
        assertThat(route.fareWon).isNull()
        assertThat(route.transfers).isNull()
        assertThat(route.distanceM).isNull()
        assertThat(route.summary).isEqualTo("도보 12분")
        server.verify()
    }

    @Test
    fun `카카오맵 링크는 출발 도착 이름을 인코딩해 이름 위도 경도 순으로 만든다`() {
        // given
        server.expectTransit(TRANSIT_RESPONSE)

        // when
        val route = findRoute("봉천동", "사당역")

        // then
        assertThat(route.landingUrl).isEqualTo(
            "https://map.kakao.com/link/by/traffic/%EB%B4%89%EC%B2%9C%EB%8F%99,37.4826,126.9413/%EC%82%AC%EB%8B%B9%EC%97%AD,37.4745,126.9816",
        )
        server.verify()
    }

    @Test
    fun `이름이 없으면 이름 파라미터를 보내지 않고 링크의 이름 칸을 비운다`() {
        // given — 좌표 4개와 좌표계 2개만 보낸다
        server.expect(requestTo(startsWith("$DAPI_TRANSIT_URL?")))
            .andExpect(queryParamCount(6))
            .andRespond(withSuccess(TRANSIT_RESPONSE, MediaType.APPLICATION_JSON))

        // when
        val route = findRoute()

        // then
        assertThat(route.landingUrl).isEqualTo(
            "https://map.kakao.com/link/by/traffic/,37.4826,126.9413/,37.4745,126.9816",
        )
        server.verify()
    }

    @Test
    fun `링크의 이름에 쉼표와 공백이 있으면 인코딩한다`() {
        // given
        server.expectTransit(TRANSIT_RESPONSE)

        // when — 쉼표는 링크의 구분자라 그대로 두면 출발 칸이 둘로 쪼개진다
        val route = findRoute("카페, 병원")

        // then
        assertThat(route.landingUrl).isEqualTo(
            "https://map.kakao.com/link/by/traffic/%EC%B9%B4%ED%8E%98%2C%20%EB%B3%91%EC%9B%90,37.4826,126.9413/,37.4745,126.9816",
        )
        server.verify()
    }

    @Test
    fun `경로가 하나도 없으면 호출 실패가 아닌 경로 없음 예외를 던진다`() {
        // given — 응답은 정상인데 routes 가 비어 있다
        server.expectTransit("""{"status": "OK", "msg": "result ok.", "meta": {"startPoint": {}}, "routes": []}""")

        // when
        val exception = assertThrows<KakaoRouteNotFoundException> { findRoute() }

        // then — KakaoApiException 으로 잡히지 않는다 — 실패가 아니라 "경로 없음" 측정 결과다
        assertThat(exception).isNotInstanceOf(KakaoApiException::class.java)
        assertThat(exception.message).doesNotContain("126.9413")
        server.verify()
    }

    @Test
    fun `경로마다 소요 시간이 없으면 경로 없음으로 본다`() {
        // given
        server.expectTransit("""{"routes": [{"properties": {"type": "BUS", "totalDistance": 1000}}]}""")

        // when & then
        assertThrows<KakaoRouteNotFoundException> { findRoute() }
        server.verify()
    }

    @Test
    fun `429 응답은 상태 코드 429 를 담은 예외로 바뀐다`() {
        // given — 대중교통 경로 무료 할당량은 하루 1,000건이다
        server.expect(requestTo(startsWith("$DAPI_TRANSIT_URL?")))
            .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS))

        // when
        val exception = assertThrows<KakaoApiException> { findRoute() }

        // then
        assertThat(exception.statusCode).isEqualTo(429)
    }

    @Test
    fun `500 응답은 상태 코드 500 을 담은 예외로 바뀐다`() {
        // given
        server.expect(requestTo(startsWith("$DAPI_TRANSIT_URL?"))).andRespond(withServerError())

        // when
        val exception = assertThrows<KakaoApiException> { findRoute() }

        // then
        assertThat(exception.statusCode).isEqualTo(500)
    }
}

private fun MockRestServiceServer.expectTransit(body: String) {
    expect(requestTo(startsWith("$DAPI_TRANSIT_URL?"))).andRespond(withSuccess(body, MediaType.APPLICATION_JSON))
}

private const val DAPI_TRANSIT_URL = "https://dapi.kakao.com/v2/routing/publictraffic"

private val TRANSIT_RESPONSE = """
    {
      "status": "OK",
      "msg": "result ok.",
      "properties": {"total": 3},
      "meta": {
        "startPoint": {"name": "봉천동", "x": "126.9413", "y": "37.4826"},
        "endPoint": {"name": "사당역", "x": "126.9816", "y": "37.4745"}
      },
      "routes": [
        {
          "properties": {
            "type": "BUS",
            "totalTime": 2580,
            "totalDistance": 9800,
            "fare": {"currency": "KRW", "value": 1400},
            "transfers": 1
          },
          "steps": [
            {"properties": {"type": "WALKING", "duration": 300, "distance": 400}},
            {"properties": {"type": "BUS", "duration": 1200, "distance": 6100, "vehicles": [{"id": "1001", "name": "관악01", "type": "마을버스"}]}},
            {"properties": {"type": "WALKING", "duration": 240, "distance": 300}},
            {"properties": {"type": "BUS", "duration": 840, "distance": 3000, "vehicles": [{"id": "1002", "name": "관악02", "type": "마을버스"}]}}
          ]
        },
        {
          "properties": {
            "type": "BUS_AND_SUBWAY",
            "totalTime": 1830,
            "totalDistance": 8150,
            "fare": {"currency": "KRW", "value": 1500},
            "transfers": 2
          },
          "steps": [
            {"properties": {"type": "WALKING", "duration": 200, "distance": 250}},
            {"properties": {"type": "SUBWAY", "duration": 480, "distance": 4000, "vehicles": [{"id": "107", "name": "7호선", "type": "7호선"}]}},
            {"properties": {"type": "WALKING", "duration": 130, "distance": 160}},
            {"properties": {"type": "BUS", "duration": 600, "distance": 3000, "vehicles": [{"id": "1001", "name": "관악01", "type": "마을버스"}]}},
            {"properties": {"type": "BUS", "duration": 420, "distance": 740, "vehicles": [{"id": "1001", "name": "관악01", "type": "마을버스"}]}}
          ]
        },
        {
          "properties": {
            "type": "SUBWAY",
            "totalTime": 3100,
            "totalDistance": 8600,
            "fare": {"currency": "KRW", "value": 1650},
            "transfers": 3
          },
          "steps": [
            {"properties": {"type": "WALKING", "duration": 60, "distance": 80}},
            {"properties": {"type": "SUBWAY", "duration": 900, "distance": 7000, "vehicles": [{"id": "107", "name": "7호선", "type": "7호선"}]}},
            {"properties": {"type": "SUBWAY", "duration": 2140, "distance": 1500, "vehicles": [{"id": "102", "name": "2호선", "type": "2호선"}]}}
          ]
        }
      ]
    }
""".trimIndent()
