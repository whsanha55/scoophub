package com.scoophub.external.kakao

import com.scoophub.global.config.ScoophubProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.client.ClientHttpRequestFactory
import org.springframework.http.client.JdkClientHttpRequestFactory
import org.springframework.web.client.RestClient
import java.net.http.HttpClient
import java.time.Duration

/**
 * Kakao API 용 RestClient 빈. 다리(leg) 하나를 5초 안에 끝내야 해서 공통 RestClientConfig(읽기 10초) 대신
 * 카카오 전용 request factory 를 단다. 클라이언트는 이 빈을 mutate 해서 호스트 주소와 인증 헤더를 덧붙인다.
 */
@Configuration
class KakaoRestClientConfig {
    @Bean
    fun kakaoRestClient(props: ScoophubProperties, restClientBuilder: RestClient.Builder): RestClient =
        restClientBuilder.requestFactory(kakaoRequestFactory(props.kakao.timeout)).build()

    private fun kakaoRequestFactory(timeout: Duration): ClientHttpRequestFactory =
        JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(timeout).build())
            .apply { setReadTimeout(timeout) }
}
