package com.scoophub.external.kakao

import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.web.client.RestClient

/** 클라이언트 테스트용 kakaoRestClient — 요청이 스텁 서버에 닿도록 mock 이 건 RestClient.Builder 를 그대로 쓴다 */
@TestConfiguration(proxyBeanMethods = false)
class KakaoStubRestClientConfig {
    @Bean
    fun kakaoRestClient(builder: RestClient.Builder): RestClient = builder.build()
}
