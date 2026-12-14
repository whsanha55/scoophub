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
import java.time.LocalDateTime

@RestClientTest(KakaoNaviClient::class)
@EnableConfigurationProperties(ScoophubProperties::class)
@TestPropertySource(properties = ["scoophub.kakao.rest-api-key=test-key"])
@Import(KakaoStubRestClientConfig::class)
class KakaoNaviClientTest @Autowired constructor(
    private val client: KakaoNaviClient,
    private val server: MockRestServiceServer,
) {
    /** 초(37초)까지 있는 출발 시각 — 요청에는 분까지만 쓴다 */
    private fun predict() = client.predict(126.9413, 37.4826, 126.9816, 37.4745, DEPARTURE_TIME)

    @Test
    fun `출발 시각을 yyyyMMddHHmm 로 보내 추천 경로 응답 첫 번째 것의 소요 시간과 거리 통행료를 파싱한다`() {
        // given — 두 번째 경로가 더 빨라도 쓰지 않는다. 추천 경로는 응답 순서가 정한다
        server.expect(requestTo(startsWith("$NAVI_DIRECTIONS_URL?")))
            .andExpect(method(HttpMethod.GET))
            .andExpect(header("Authorization", "KakaoAK test-key"))
            .andExpect(queryParam("origin", "126.9413,37.4826"))
            .andExpect(queryParam("destination", "126.9816,37.4745"))
            .andExpect(queryParam("departure_time", "202612151808"))
            .andExpect(queryParam("priority", "RECOMMEND"))
            .andExpect(queryParamCount(4))
            .andRespond(withSuccess(DIRECTIONS_RESPONSE, MediaType.APPLICATION_JSON))

        // when
        val prediction = predict()

        // then — 초(1,250)는 20.8분이라 21분
        assertThat(prediction.minutes).isEqualTo(21)
        assertThat(prediction.distanceM).isEqualTo(8450)
        assertThat(prediction.tollWon).isEqualTo(1800)
        assertThat(prediction.summary).isEqualTo("8.5km, 유료도로 포함")
        server.verify()
    }

    @Test
    fun `통행료가 없으면 0 으로 두고 요약은 유료도로가 없다고 적는다`() {
        // given — fare 에 toll 이 없다
        server.expect(requestTo(startsWith("$NAVI_DIRECTIONS_URL?")))
            .andRespond(
                withSuccess(
                    """
                    {"routes": [{"summary": {"distance": 12040, "duration": 300, "fare": {"taxi": 9000}}}]}
                    """.trimIndent(),
                    MediaType.APPLICATION_JSON,
                ),
            )

        // when
        val prediction = client.predict(126.9413, 37.4826, 126.9816, 37.4745, DEPARTURE_TIME)

        // then
        assertThat(prediction.tollWon).isZero()
        assertThat(prediction.summary).isEqualTo("12.0km, 유료도로 없음")
        server.verify()
    }

    @Test
    fun `경로가 하나도 없으면 호출 실패가 아닌 경로 없음 예외를 던진다`() {
        // given
        server.expectDirectionsWith("""{"routes": []}""")

        // when
        val exception = assertThrows<KakaoRouteNotFoundException> { predict() }

        // then — KakaoApiException 으로 잡히지 않는다. 실패가 아니라 "경로 없음" 측정 결과다
        assertThat(exception).isNotInstanceOf(KakaoApiException::class.java)
        server.verify()
    }

    @Test
    fun `첫 경로에 소요 시간이 없으면 경로 없음이 아니라 상태 코드 없는 호출 실패로 본다`() {
        // given — routes 는 있는데 쓸 수 없는 응답이다. "경로 없음" 으로 기록되면 안 된다
        server.expectDirectionsWith("""{"routes": [{"summary": {"distance": 1000}}]}""")

        // when
        val exception = assertThrows<KakaoApiException> { predict() }

        // then
        assertThat(exception.statusCode).isNull()
        server.verify()
    }

    @Test
    fun `429 응답은 상태 코드 429 를 담은 예외로 바뀐다`() {
        // given — 자동차 길찾기 무료 할당량은 하루 5,000건이다
        server.expect(requestTo(startsWith("$NAVI_DIRECTIONS_URL?")))
            .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS))

        // when
        val exception = assertThrows<KakaoApiException> { predict() }

        // then
        assertThat(exception.statusCode).isEqualTo(429)
    }

    @Test
    fun `500 응답은 상태 코드 500 을 담은 예외로 바뀐다`() {
        // given
        server.expect(requestTo(startsWith("$NAVI_DIRECTIONS_URL?"))).andRespond(withServerError())

        // when
        val exception = assertThrows<KakaoApiException> { predict() }

        // then
        assertThat(exception.statusCode).isEqualTo(500)
    }
}

private fun MockRestServiceServer.expectDirectionsWith(body: String) {
    expect(requestTo(startsWith("$NAVI_DIRECTIONS_URL?"))).andRespond(withSuccess(body, MediaType.APPLICATION_JSON))
}

private val DEPARTURE_TIME: LocalDateTime = LocalDateTime.of(2026, 12, 15, 18, 8, 37)

private const val NAVI_DIRECTIONS_URL = "https://apis-navi.kakaomobility.com/v1/future/directions"

private val DIRECTIONS_RESPONSE = """
    {
      "routes": [
        {
          "summary": {
            "origin": {"x": 126.9413, "y": 37.4826},
            "destination": {"x": 126.9816, "y": 37.4745},
            "distance": 8450,
            "duration": 1250,
            "fare": {"taxi": 12500, "toll": 1800}
          },
          "sections": [
            {"guides": [{"road_name": "봉천로"}, {"road_name": "남부순환로"}]}
          ]
        },
        {
          "summary": {
            "origin": {"x": 126.9413, "y": 37.4826},
            "destination": {"x": 126.9816, "y": 37.4745},
            "distance": 9100,
            "duration": 1100,
            "fare": {"taxi": 13000, "toll": 0}
          },
          "sections": []
        }
      ]
    }
""".trimIndent()
