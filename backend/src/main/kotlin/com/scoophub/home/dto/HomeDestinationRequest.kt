package com.scoophub.home.dto

import io.swagger.v3.oas.annotations.media.Schema
import java.time.LocalTime

/**
 * 목적지 등록·변경 요청.
 * POST: name·lat·lng·arrive_time 필수, 나머지는 생략하면 기본값.
 * PATCH: 보내지 않은 키는 바꾸지 않는다. 키를 null 로 보내면 선택 입력(max_minutes·parking_won)은 지우고, 없을 수 없는 값은 400 이다
 */
data class HomeDestinationRequest(
    @field:Schema(description = "이름 (1~100자)", example = "회사")
    val name: String? = null,
    @field:Schema(description = "장소 검색에서 고른 이름 (200자 이내)", example = "판교테크노밸리")
    val placeName: String? = null,
    @field:Schema(description = "주소 (200자 이내)", example = "경기 성남시 분당구 판교역로 166")
    val address: String? = null,
    @field:Schema(description = "위도 (33~39)", example = "37.3948")
    val lat: Double? = null,
    @field:Schema(description = "경도 (124~133)", example = "127.1116")
    val lng: Double? = null,
    @field:Schema(description = "주당 방문 횟수 (1~7). 생략하면 5", example = "5")
    val visitsPerWeek: Int? = null,
    @field:Schema(description = "도착 시각 (KST, HH:mm)", example = "08:30")
    val arriveTime: LocalTime? = null,
    @field:Schema(description = "편도 최대 허용 시간 (분, 0 이상). 없으면 감점 없음", example = "60")
    val maxMinutes: Int? = null,
    @field:Schema(description = "이동 수단 — TRANSIT | CAR. 생략하면 TRANSIT", example = "TRANSIT")
    val mode: String? = null,
    @field:Schema(description = "자차: 방문 1회 주차비 (원, 0 이상)", example = "3000")
    val parkingWon: Int? = null,
    @field:Schema(description = "측정·점수에 넣는지. 생략하면 true", example = "true")
    val enabled: Boolean? = null,
    @field:Schema(description = "정렬 순서. 생략하면 0", example = "0")
    val sortOrder: Int? = null,
)
