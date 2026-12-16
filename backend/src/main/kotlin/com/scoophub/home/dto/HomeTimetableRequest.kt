package com.scoophub.home.dto

import com.scoophub.home.vo.HomePoint
import io.swagger.v3.oas.annotations.media.Schema
import jakarta.validation.Valid
import jakarta.validation.constraints.DecimalMax
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size

/** 시간표 요청 — 핀·목적지는 각 1~[MAX_POINTS] 개. 요청 한 번에 카카오 쿼터를 다 쓰지 않게 상한을 둔다 (#385) */
data class HomeTimetableRequest(
    @field:Schema(description = "핀(출발점) — 응답의 pins·cells 행이 이 순서다")
    @field:Size(min = 1, max = MAX_POINTS)
    @field:Valid
    val pins: List<HomePointRequest>,

    @field:Schema(description = "목적지 — 응답의 destinations·cells 열이 이 순서다")
    @field:Size(min = 1, max = MAX_POINTS)
    @field:Valid
    val destinations: List<HomePointRequest>,
) {
    fun toPins(): List<HomePoint> = pins.map { it.toPoint() }

    fun toDestinations(): List<HomePoint> = destinations.map { it.toPoint() }

    companion object {
        const val MAX_POINTS = 10
    }
}

data class HomePointRequest(
    @field:Schema(description = "이름", example = "집 A")
    @field:NotBlank
    @field:Size(max = 50)
    val name: String,

    @field:Schema(description = "위도 (WGS84), 대한민국 범위 33~39", example = "37.5446")
    @field:DecimalMin(MIN_LAT)
    @field:DecimalMax(MAX_LAT)
    val lat: Double,

    @field:Schema(description = "경도 (WGS84), 대한민국 범위 124~133", example = "127.0559")
    @field:DecimalMin(MIN_LNG)
    @field:DecimalMax(MAX_LNG)
    val lng: Double,
) {
    fun toPoint() = HomePoint(name.trim(), lat, lng)

    companion object {
        /** 대한민국 범위(끝값 포함). 지하철 시간표에 쓸 점이라 이 밖은 받지 않는다 — 어차피 '—' 칸이고 카카오 쿼터만 쓴다 */
        const val MIN_LAT = "33.0"
        const val MAX_LAT = "39.0"
        const val MIN_LNG = "124.0"
        const val MAX_LNG = "133.0"
    }
}
