package com.scoophub.external.kakao

import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.global.config.ScoophubProperties
import com.scoophub.global.jackson.elements
import com.scoophub.global.jackson.scalar
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import org.springframework.web.util.UriUtils
import tools.jackson.databind.JsonNode
import java.nio.charset.StandardCharsets

/** 카카오 대중교통 경로 API — 출발지·도착지 사이 경로 중 가장 빠른 것 하나를 돌려준다. 좌표는 WGS84 다 */
@Component
class KakaoTransitClient(restClient: RestClient, props: ScoophubProperties) {
    private val restClient = restClient.forKakao(props.kakao.dapiUrl, props.kakao.restApiKey)

    /**
     * 가장 빠른 경로. 응답의 routes 는 시간순이 아니라서 최소 totalTime 을 직접 고른다.
     * 경로가 아예 없으면 [KakaoRouteNotFoundException] — 호출 실패가 아니라 측정 결과다.
     */
    fun route(
        startLng: Double,
        startLat: Double,
        endLng: Double,
        endLat: Double,
        startName: String?,
        endName: String?,
    ): KakaoTransitRoute {
        val root = request(startLng, startLat, endLng, endLat, startName, endName)
        val (fastest, totalSeconds) = root["routes"].elements()
            .mapNotNull { route -> route["properties"].int("totalTime")?.let { route to it } }
            .minByOrNull { it.second }
            ?: throw KakaoRouteNotFoundException(NO_ROUTE_MESSAGE)
        val properties = fastest["properties"]
        val transfers = properties.int("transfers")
        return KakaoTransitRoute(
            minutes = toMinutes(totalSeconds),
            fareWon = properties["fare"].int("value"),
            transfers = transfers,
            distanceM = properties.int("totalDistance"),
            summary = summarize(fastest, transfers),
            landingUrl = landingUrl(startLng, startLat, endLng, endLat, startName, endName),
            routeType = properties.scalar("type") ?: "",
        )
    }

    private fun request(
        startLng: Double,
        startLat: Double,
        endLng: Double,
        endLat: Double,
        startName: String?,
        endName: String?,
    ): JsonNode = restClient.getKakaoJson { builder ->
        builder.path(ROUTE_PATH)
            .queryParam("start_x", startLng)
            .queryParam("start_y", startLat)
            .queryParam("end_x", endLng)
            .queryParam("end_y", endLat)
            .queryParam("input_coord", WGS84)
            .queryParam("output_coord", WGS84)
            .apply {
                // 이름은 사용자 입력이라 변수로 넘겨 한 번만 인코딩한다. 없는 이름은 파라미터도 보내지 않는다
                if (startName != null) queryParam("s_name", "{sName}")
                if (endName != null) queryParam("e_name", "{eName}")
            }
            .build(mapOf("sName" to startName.orEmpty(), "eName" to endName.orEmpty()))
    }

    /** 탄 노선명(순서대로, 중복 없이)·환승 횟수·도보 시간 — 예: "7호선 → 관악01, 환승 2회, 도보 6분" */
    private fun summarize(route: JsonNode, transfers: Int?): String {
        val steps = route["steps"].elements().mapNotNull { it["properties"] }
        val lineNames = steps
            .flatMap { it["vehicles"].elements() }
            .mapNotNull { it.text("name") }
            .distinct()
        // 도보는 구간마다 반올림하지 않고 다 더한 뒤에 한 번만 반올림한다
        val walkSeconds = steps
            .filter { it.text("type") == WALKING }
            .sumOf { it.int("duration") ?: 0 }
        return buildList {
            if (lineNames.isNotEmpty()) add(lineNames.joinToString(" → "))
            transfers?.let { add("환승 ${it}회") }
            add("도보 ${toMinutes(walkSeconds)}분")
        }.joinToString(", ")
    }

    /** 카카오맵 대중교통 길찾기 링크 — 출발/도착 칸은 "이름,위도,경도" 순이고 이름은 경로 조각으로 인코딩한다 */
    private fun landingUrl(
        startLng: Double,
        startLat: Double,
        endLng: Double,
        endLat: Double,
        startName: String?,
        endName: String?,
    ): String = "$LANDING_URL/${stop(startName, startLat, startLng)}/${stop(endName, endLat, endLng)}"

    private fun stop(name: String?, lat: Double, lng: Double): String = "${name?.let(::encodeName).orEmpty()},$lat,$lng"

    /** 쉼표는 링크의 구분자라 경로 조각 인코딩이 그대로 두는 쉼표까지 감싼다 */
    private fun encodeName(name: String): String =
        UriUtils.encodePathSegment(name, StandardCharsets.UTF_8).replace(",", "%2C")

    private fun toMinutes(seconds: Int): Int = (seconds + HALF_MINUTE_SECONDS) / SECONDS_PER_MINUTE

    companion object {
        private const val ROUTE_PATH = "/v2/routing/publictraffic"
        private const val LANDING_URL = "https://map.kakao.com/link/by/traffic"
        private const val NO_ROUTE_MESSAGE = "대중교통 경로 없음"
        private const val WGS84 = "WGS84"
        private const val WALKING = "WALKING"
        private const val SECONDS_PER_MINUTE = 60
        private const val HALF_MINUTE_SECONDS = 30
    }
}
