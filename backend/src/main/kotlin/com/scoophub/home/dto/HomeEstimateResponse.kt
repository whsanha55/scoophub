package com.scoophub.home.dto

import com.fasterxml.jackson.annotation.JsonInclude
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomeTransitEstimate
import io.swagger.v3.oas.annotations.media.Schema

/** 대중교통 추정 응답 — 경로가 없으면 시간·탑승 구간이 null 이다 — 키는 남긴다 */
@JsonInclude(JsonInclude.Include.ALWAYS)
data class HomeEstimateResponse(
    @field:Schema(description = "가장 빠른 대중교통 경로의 시간 (분, 버스 포함, 조회 시각 기준). 경로가 없으면 null", example = "23")
    val minutes: Int?,
    // 시간표 칸의 transfers(환승 횟수)와 뜻이 다르다 — 버스 1회 탑승은 탑승 구간 1·환승 0이다
    @field:Schema(description = "탑승 구간 수 (버스·지하철 구간마다 1, 환승 횟수가 아니다). 경로가 없으면 null", example = "1")
    val transitSections: Int?,
    @field:Schema(description = "카카오를 부른 시각 (KST, ISO-8601)", example = "2026-12-15T07:30:00+09:00")
    val queriedAt: String,
    @field:Schema(description = "잰 방법 — transit 고정", example = "transit")
    val method: String,
) {
    companion object {
        const val METHOD_TRANSIT = "transit"

        fun from(estimate: HomeTransitEstimate) = HomeEstimateResponse(
            minutes = estimate.minutes,
            transitSections = estimate.transitSections,
            queriedAt = HomeKst.isoKst(estimate.queriedAt),
            method = METHOD_TRANSIT,
        )
    }
}
