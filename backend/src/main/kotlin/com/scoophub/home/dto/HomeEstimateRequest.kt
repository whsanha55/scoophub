package com.scoophub.home.dto

import com.scoophub.home.vo.HomePoint
import io.swagger.v3.oas.annotations.media.Schema
import jakarta.validation.Valid

/** 대중교통 추정 요청 — 지하철로 이어지지 않는 칸 하나(핀 → 목적지). 점 검증은 시간표 요청과 같다 */
data class HomeEstimateRequest(
    @field:Schema(description = "출발점(핀) — 시간표 요청의 pins 와 같은 점")
    @field:Valid
    val pin: HomePointRequest,

    @field:Schema(description = "도착점(목적지) — 시간표 요청의 destinations 와 같은 점")
    @field:Valid
    val destination: HomePointRequest,
) {
    fun toPin(): HomePoint = pin.toPoint()

    fun toDestination(): HomePoint = destination.toPoint()
}
