package com.scoophub.external.kakao

import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatusCode
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientException
import org.springframework.web.util.UriBuilder
import tools.jackson.databind.JsonNode
import java.net.URI

/** 호스트별 클라이언트 — Kakao 인증 헤더, 기본 주소, HTTP 오류 변환을 정한다 */
internal fun RestClient.forKakao(baseUrl: String, restApiKey: String): RestClient = mutate()
    .baseUrl(baseUrl)
    .defaultHeader(HttpHeaders.AUTHORIZATION, "KakaoAK $restApiKey")
    .defaultStatusHandler(HttpStatusCode::isError) { _, response ->
        // 예외 메시지에는 상태 코드만 넣는다 — 응답 본문은 로그로 그대로 흐르고 요청 URL 에는 좌표·이름이 있다
        val status = response.statusCode.value()
        throw KakaoApiException(status, "HTTP $status")
    }
    .build()

/** Kakao API GET. HTTP 오류는 상태 코드를 담은 KakaoApiException 으로, 그 외 실패는 statusCode 없이 바꾼다 */
internal fun RestClient.getKakaoJson(uri: (UriBuilder) -> URI): JsonNode = try {
    get().uri(uri).retrieve().body(JsonNode::class.java) ?: throw KakaoApiException(null, "빈 응답")
} catch (e: RestClientException) {
    throw KakaoApiException(null, "요청 실패(${e.rootCauseName()})")
}

/** RestClientException 의 메시지에는 좌표·이름이 담긴 요청 URL 이 들어 있어 원인 타입 이름만 옮긴다 */
private fun Throwable.rootCauseName(): String = generateSequence(this) { it.cause }.last().javaClass.simpleName
