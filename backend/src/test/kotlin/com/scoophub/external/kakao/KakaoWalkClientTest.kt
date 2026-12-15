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
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withStatus
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess

@RestClientTest(KakaoWalkClient::class)
@EnableConfigurationProperties(ScoophubProperties::class)
@TestPropertySource(properties = ["scoophub.kakao.rest-api-key=test-key"])
@Import(KakaoStubRestClientConfig::class)
class KakaoWalkClientTest @Autowired constructor(
    private val client: KakaoWalkClient,
    private val server: MockRestServiceServer,
) {
    private fun walk() = client.walkSeconds(127.1111, 37.3947, 127.1262, 37.4199)

    private fun expectWalk(body: String) {
        server.expect(requestTo(startsWith(WALK_URL))).andRespond(withSuccess(body, MediaType.APPLICATION_JSON))
    }

    @Test
    fun `출발 도착 좌표를 보내 총 소요 시간(초)을 돌려준다`() {
        // given — 카카오 문서의 예제 응답
        server.expect(requestTo(startsWith("$WALK_URL?")))
            .andExpect(method(HttpMethod.GET))
            .andExpect(header("Authorization", "KakaoAK test-key"))
            .andExpect(queryParam("start_x", "127.1111"))
            .andExpect(queryParam("start_y", "37.3947"))
            .andExpect(queryParam("end_x", "127.1262"))
            .andExpect(queryParam("end_y", "37.4199"))
            .andRespond(
                withSuccess(
                    """{"status": "OK", "route": {"properties": {"totalDistance": 4025, "totalTime": 3914}, "legs": []}}""",
                    MediaType.APPLICATION_JSON,
                ),
            )

        // when
        val seconds = walk()

        // then
        assertThat(seconds).isEqualTo(3914)
        server.verify()
    }

    @Test
    fun `status 가 OK 가 아니면 호출 실패가 아닌 경로 없음 예외를 던진다`() {
        // given — 너무 멀면 route 없이 status 만 온다
        expectWalk("""{"status": "TOO_FAR_AWAY"}""")

        // when
        val exception = assertThrows<KakaoRouteNotFoundException> { walk() }

        // then
        assertThat(exception).isNotInstanceOf(KakaoApiException::class.java)
        server.verify()
    }

    @Test
    fun `소요 시간이 없으면 경로 없음으로 본다`() {
        // given
        expectWalk("""{"status": "OK", "route": {"properties": {"totalDistance": 100}}}""")

        // when & then
        assertThrows<KakaoRouteNotFoundException> { walk() }
        server.verify()
    }

    @Test
    fun `429 응답은 상태 코드 429 를 담은 예외로 바뀐다`() {
        // given — 도보 길찾기 무료 할당량은 하루 1,000건이다
        server.expect(requestTo(startsWith(WALK_URL))).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS))

        // when
        val exception = assertThrows<KakaoApiException> { walk() }

        // then
        assertThat(exception.statusCode).isEqualTo(429)
    }

    companion object {
        private const val WALK_URL = "https://dapi.kakao.com/v2/routing/walk"
    }
}
