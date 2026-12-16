package com.scoophub.external.kakao

import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.global.config.ScoophubProperties
import com.scoophub.global.jackson.elements
import com.scoophub.global.jackson.scalar
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient

/** 카카오 대중교통 경로 API — 출발지·도착지 사이 가장 빠른 경로. 좌표는 WGS84 다 */
@Component
class KakaoTransitClient(restClient: RestClient, props: ScoophubProperties) {
    private val restClient = restClient.forKakao(props.kakao.dapiUrl, props.kakao.restApiKey)

    /**
     * 가장 빠른 경로의 시간(분, 반올림). 경로가 아예 없으면 [KakaoRouteNotFoundException] — 호출 실패가 아니라 측정 결과다.
     */
    fun minutes(startLng: Double, startLat: Double, endLng: Double, endLat: Double): Int =
        toMinutes(fastestRoute(startLng, startLat, endLng, endLat).seconds)

    /**
     * 가장 빠른 경로. 응답의 routes 는 시간순이 아니어서 최소 totalTime 을 직접 고르고, 같으면 탑승 구간이 적은 쪽을 고른다.
     * 탑승 구간 수는 그 경로의 steps 중 걷기가 아닌 구간(BUS·SUBWAY…)의 수다 — 시간과 함께 한 번의 호출로 얻는다.
     */
    fun fastestRoute(startLng: Double, startLat: Double, endLng: Double, endLat: Double): KakaoTransitRoute {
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
        return root["routes"].elements()
            .mapNotNull { route ->
                val seconds = route["properties"].int("totalTime") ?: return@mapNotNull null
                val transitSections = route["steps"].elements().count { it["properties"].scalar("type") != WALKING }
                KakaoTransitRoute(seconds, transitSections)
            }
            .minWithOrNull(compareBy<KakaoTransitRoute> { it.seconds }.thenBy { it.transitSections })
            ?: throw KakaoRouteNotFoundException(NO_ROUTE_MESSAGE)
    }

    companion object {
        private const val ROUTE_PATH = "/v2/routing/publictraffic"
        private const val NO_ROUTE_MESSAGE = "대중교통 경로 없음"
        private const val WGS84 = "WGS84"

        /** steps 의 type — 걷기는 탑승 구간이 아니다. 모르는 type 은 탑승으로 센다 */
        private const val WALKING = "WALKING"
    }
}
