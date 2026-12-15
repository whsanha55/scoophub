package com.scoophub.external.kakao

import com.scoophub.global.config.ScoophubProperties
import com.scoophub.global.jackson.scalar
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient

/** 카카오 도보 길찾기 API — 두 지점 사이 걸어서 걸리는 시간. 좌표는 WGS84 다 */
@Component
class KakaoWalkClient(restClient: RestClient, props: ScoophubProperties) {
    private val restClient = restClient.forKakao(props.kakao.dapiUrl, props.kakao.restApiKey)

    /**
     * 걸리는 시간(초). status 가 OK 가 아니면(너무 멂·길 없음 등) [KakaoRouteNotFoundException] — 호출 실패가 아니라 측정 결과다
     */
    fun walkSeconds(startLng: Double, startLat: Double, endLng: Double, endLat: Double): Int {
        val root = restClient.getKakaoJson { builder ->
            builder.path(WALK_PATH)
                .queryParam("start_x", startLng)
                .queryParam("start_y", startLat)
                .queryParam("end_x", endLng)
                .queryParam("end_y", endLat)
                .build()
        }
        if (root.scalar("status") != STATUS_OK) {
            throw KakaoRouteNotFoundException(NO_ROUTE_MESSAGE)
        }
        return root["route"]?.get("properties").int("totalTime") ?: throw KakaoRouteNotFoundException(NO_ROUTE_MESSAGE)
    }

    companion object {
        private const val WALK_PATH = "/v2/routing/walk"
        private const val STATUS_OK = "OK"
        private const val NO_ROUTE_MESSAGE = "도보 경로 없음"
    }
}
