package com.scoophub.home.dto

import io.swagger.v3.oas.annotations.media.Schema

/** 노트 설정 — PATCH 는 보낸 키만 바꾼다. 키를 null 로 보내면 지워 그 값은 기본값으로 돌아간다 */
data class HomeSettingsRequest(
    @field:Schema(description = "자차 연비 (km/L, 0보다 커야 한다). 생략하면 기본값 12.0", example = "12.0")
    val fuelEfficiency: Double? = null,
    @field:Schema(description = "유류비 (원/L, 0 이상). 생략하면 기본값 1750", example = "1750")
    val fuelPrice: Int? = null,
    @field:Schema(description = "전월세 전환율 (연 %, 0 이상). 생략하면 기본값 4.5", example = "4.5")
    val conversionRate: Double? = null,
)

/**
 * 비교 노트 등록·변경 요청.
 * POST: title 필수, 나머지는 생략하면 기본값.
 * PATCH: 보내지 않은 키는 바꾸지 않고, 키를 null 로 보내면 지운다(없을 수 없는 값은 400) — DTO 에서는 둘 다 null 이라
 * 컨트롤러가 본문에 있는 키를 따로 서비스에 넘긴다
 */
data class HomeNoteRequest(
    @field:Schema(description = "제목 (1~100자)", example = "2026년 겨울 이사")
    val title: String? = null,
    @field:Schema(description = "평점 가중치 — 시간 (0~1). 생략하면 0.4", example = "0.4")
    val weightTime: Double? = null,
    @field:Schema(description = "평점 가중치 — 비용 (0~1). 생략하면 0.4", example = "0.4")
    val weightCost: Double? = null,
    @field:Schema(description = "평점 가중치 — 주거 (0~1). 생략하면 0.2", example = "0.2")
    val weightHome: Double? = null,
    @field:Schema(description = "월 총비용 예산 (만원, 0 이상). 없으면 비용 점수가 후보 중 최저가 기준", example = "150")
    val budgetMonthlyWan: Int? = null,
    @field:Schema(
        description = "자차 연비·유류비, 전월세 전환율 — 보낸 키만 바꾼다. 키를 null 로 보내면 기본값으로 되돌린다",
        example = "{\"fuel_efficiency\": 12.0}",
    )
    val settings: HomeSettingsRequest? = null,
)
