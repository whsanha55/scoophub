package com.scoophub.external.kakao

import com.scoophub.external.kakao.dto.KakaoCarPrediction
import com.scoophub.global.config.ScoophubProperties
import com.scoophub.global.jackson.elements
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import tools.jackson.databind.JsonNode
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** 카카오내비 미래 운행 예측 API — 출발 시각을 정해 두고 자동차 예상 운행을 구한다. 좌표는 WGS84 다 */
@Component
class KakaoNaviClient(restClient: RestClient, props: ScoophubProperties) {
    private val restClient = restClient.forKakao(props.kakao.naviUrl, props.kakao.restApiKey)

    /**
     * 추천 경로(응답 첫 번째)의 예상 운행. 출발 시각은 7일 뒤까지만 받는다.
     * [departureTime] 은 카카오에 그대로 보내는 KST 벽시계 시간이다 — 요청 형식이 yyyyMMddHHmm 이라 LocalDateTime 으로 받는다
     */
    fun predict(
        startLng: Double,
        startLat: Double,
        endLng: Double,
        endLat: Double,
        departureTime: LocalDateTime,
    ): KakaoCarPrediction {
        val root = restClient.getKakaoJson { builder ->
            builder.path(DIRECTIONS_PATH)
                .queryParam("origin", "$startLng,$startLat")
                .queryParam("destination", "$endLng,$endLat")
                .queryParam("departure_time", departureTime.format(DEPARTURE_TIME_FORMAT))
                .queryParam("priority", RECOMMEND)
                .build()
        }
        val summary = root["routes"].elements().firstOrNull()?.get("summary")
            ?: throw KakaoRouteNotFoundException(NO_ROUTE_MESSAGE)
        val distanceM = summary.requiredInt("distance")
        val tollWon = summary["fare"].int("toll") ?: 0
        return KakaoCarPrediction(
            minutes = toMinutes(summary.requiredInt("duration")),
            distanceM = distanceM,
            tollWon = tollWon,
            summary = describe(distanceM, tollWon),
        )
    }

    /** 필수 숫자 필드. 경로는 있는데 값이 없으면 응답 계약이 깨진 것이니 "경로 없음" 이 아니라 호출 실패로 본다 */
    private fun JsonNode.requiredInt(field: String): Int =
        int(field) ?: throw KakaoApiException(null, "응답에 $field 이 없다")

    /** 거리는 km 소수 첫째 자리까지. 통행료가 있으면 유료도로를 지난 것이다 — 예: "8.5km, 유료도로 포함" */
    private fun describe(distanceM: Int, tollWon: Int): String {
        val km = BigDecimal(distanceM)
            .divide(METRES_PER_KILOMETRE)
            .setScale(KILOMETRE_SCALE, RoundingMode.HALF_UP)
        val toll = if (tollWon > 0) "유료도로 포함" else "유료도로 없음"
        return "${km.toPlainString()}km, $toll"
    }

    companion object {
        private const val DIRECTIONS_PATH = "/v1/future/directions"
        private const val RECOMMEND = "RECOMMEND"
        private const val NO_ROUTE_MESSAGE = "자동차 경로 없음"
        private val METRES_PER_KILOMETRE = BigDecimal(1_000)
        private const val KILOMETRE_SCALE = 1
        private val DEPARTURE_TIME_FORMAT: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyyMMddHHmm", Locale.ROOT)
    }
}
