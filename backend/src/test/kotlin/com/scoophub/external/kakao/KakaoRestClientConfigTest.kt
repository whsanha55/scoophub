package com.scoophub.external.kakao

import com.scoophub.global.config.ScoophubProperties
import com.scoophub.scoophubProperties
import com.sun.net.httpserver.HttpServer
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.http.HttpStatus
import org.springframework.web.client.RestClient
import java.net.InetSocketAddress
import java.time.Duration
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.system.measureTimeMillis

/** 카카오 전용 timeout 이 실제 요청에 걸리는지 — 스텁이 아니라 진짜 소켓으로 확인한다 */
class KakaoRestClientConfigTest {
    @Test
    fun `timeout 안에 응답이 없으면 상태 코드 없는 예외로 바뀐다`() {
        // given — 응답을 시험이 끝날 때까지 미루는 서버
        val release = CountDownLatch(1)
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/slow") { exchange ->
            release.await(RELEASE_WAIT_SECONDS, TimeUnit.SECONDS)
            runCatching {
                exchange.sendResponseHeaders(HttpStatus.OK.value(), NO_RESPONSE_BODY)
                exchange.close()
            }
        }
        server.start()
        try {
            val props = scoophubProperties().copy(
                kakao = ScoophubProperties.Kakao(restApiKey = "test-key", timeout = TIMEOUT),
            )
            val restClient = KakaoRestClientConfig()
                .kakaoRestClient(props, RestClient.builder())
                .forKakao("http://127.0.0.1:${server.address.port}", props.kakao.restApiKey)

            // when
            val exception: KakaoApiException
            val elapsedMillis = measureTimeMillis {
                exception = assertThrows { restClient.getKakaoJson { it.path("/slow").build() } }
            }

            // then — 서버가 응답을 안 했으니 timeout 으로 끝나야 한다
            assertThat(exception.statusCode).isNull()
            assertThat(exception.message).contains("HttpTimeoutException")
            assertThat(exception.message).doesNotContain("/slow")
            assertThat(elapsedMillis).isLessThan(RELEASE_WAIT_SECONDS * 1_000)
        } finally {
            release.countDown()
            server.stop(STOP_IMMEDIATELY)
        }
    }

    companion object {
        private val TIMEOUT: Duration = Duration.ofMillis(200)
        private const val RELEASE_WAIT_SECONDS = 5L
        private const val NO_RESPONSE_BODY = -1L
        private const val STOP_IMMEDIATELY = 0
    }
}
