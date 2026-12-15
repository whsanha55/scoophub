package com.scoophub.external.kakao

import com.scoophub.global.config.ScoophubProperties
import com.scoophub.global.jackson.elements
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient

/** 카카오 대중교통 경로 API — 출발지·도착지 사이 가장 빠른 경로의 시간. 좌표는 WGS84 다 */
@Component
class KakaoTransitClient(restClient: RestClient, props: ScoophubProperties) {
    private val restClient = restClient.forKakao(props.kakao.dapiUrl, props.kakao.restApiKey)

    /**
     * 가장 빠른 경로의 시간(분, 반올림). 응답의 routes 는 시간순이 아니라서 최소 totalTime 을 직접 고른다.
     * 경로가 아예 없으면 [KakaoRouteNotFoundException] — 호출 실패가 아니라 측정 결과다.
     */
    fun minutes(startLng: Double, startLat: Double, endLng: Double, endLat: Double): Int {
        val root = restClient.getKakaoJson { builder ->
            builder.path(ROUTE_PATH)
                .queryParam("start_x", startLng)
                .queryParam("start_y", startLat)
                .queryParam("end_x", endLng)
                .queryParam("end_y", endLat)
                .queryParam("input_coord", WGS84)
                .queryParam("output_coord", WGS84)
                .build()
        }
        val totalSeconds = root["routes"].elements()
            .mapNotNull { route -> route["properties"].int("totalTime") }
            .minOrNull()
            ?: throw KakaoRouteNotFoundException(NO_ROUTE_MESSAGE)
        return toMinutes(totalSeconds)
    }

    companion object {
        private const val ROUTE_PATH = "/v2/routing/publictraffic"
        private const val NO_ROUTE_MESSAGE = "대중교통 경로 없음"
        private const val WGS84 = "WGS84"
    }
}
