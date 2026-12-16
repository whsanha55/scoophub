package com.scoophub.external.kakao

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
    private fun findRoute() = client.minutes(126.9413, 37.4826, 126.9816, 37.4745)

    @Test
    fun `가장 빠른 경로의 시간과 탑승 구간 수를 한 번의 호출로 돌려준다`() {
        // given
        server.expectTransit(TRANSIT_RESPONSE)

        // when
        val route = client.fastestRoute(126.9413, 37.4826, 126.9816, 37.4745)

        // then — 두 번째 경로(1,830초). 걷기 아닌 구간(지하철 1 + 버스 2)이 탑승 구간이다
        assertThat(route.seconds).isEqualTo(1830)
        assertThat(route.transitSections).isEqualTo(3)
        server.verify()
    }

    @Test
    fun `경로마다 소요 시간이 같으면 탑승 구간이 적은 쪽을 고른다`() {
        // given
        server.expectTransit(
            """
            {"routes": [
              {"properties": {"totalTime": 900}, "steps": [
                {"properties": {"type": "BUS", "duration": 900}},
                {"properties": {"type": "WALKING", "duration": 1}},
                {"properties": {"type": "SUBWAY", "duration": 1}}]},
              {"properties": {"totalTime": 900}, "steps": [{"properties": {"type": "BUS", "duration": 900}}]}
            ]}
            """.trimIndent(),
        )

        // when
        val route = client.fastestRoute(126.9413, 37.4826, 126.9816, 37.4745)

        // then
        assertThat(route.transitSections).isEqualTo(1)
        server.verify()
    }

    @Test
    fun `출발 도착 좌표를 보내 시간순이 아닌 경로 중 가장 빠른 것의 시간을 고른다`() {
        // given — routes 는 느린 것, 빠른 것, 가장 느린 것 순서다
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/routing/publictraffic?")))
            .andExpect(method(HttpMethod.GET))
            .andExpect(header("Authorization", "KakaoAK test-key"))
            .andExpect(queryParam("start_x", "126.9413"))
            .andExpect(queryParam("start_y", "37.4826"))
            .andExpect(queryParam("end_x", "126.9816"))
            .andExpect(queryParam("end_y", "37.4745"))
            .andExpect(queryParam("input_coord", "WGS84"))
            .andExpect(queryParam("output_coord", "WGS84"))
            .andExpect(queryParamCount(6))
            .andRespond(withSuccess(TRANSIT_RESPONSE, MediaType.APPLICATION_JSON))

        // when
        val minutes = findRoute()

        // then — 두 번째 경로(1,830초 → 31분). 30.5분을 31분으로 반올림한다
        assertThat(minutes).isEqualTo(31)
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
