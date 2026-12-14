package com.scoophub.home.dto

import com.scoophub.home.enums.HomeCandidateKind
import io.swagger.v3.oas.annotations.media.Schema

/**
 * 후보지 등록·변경 요청.
 * POST: name·kind·lat·lng·deposit_wan·rent_wan 필수, 나머지는 생략하면 기본값.
 * PATCH: 보내지 않은 키는 바꾸지 않는다. 키를 null 로 보내면 선택 입력(home_score)은 지우고, 없을 수 없는 값은 400 이다
 */
data class HomeCandidateRequest(
    @field:Schema(description = "이름 (1~100자)", example = "판교 백현동 아파트")
    val name: String? = null,
    @field:Schema(
        description = "종류 코드 — 아파트 APARTMENT · 빌라·다세대 VILLA · 오피스텔 OFFICETEL · 단독주택 DETACHED · 동네 TOWN",
        example = "APARTMENT",
    )
    val kind: HomeCandidateKind? = null,
    @field:Schema(description = "장소 검색에서 고른 이름 (200자 이내)", example = "백현동 힐스테이트")
    val placeName: String? = null,
    @field:Schema(description = "주소 (200자 이내)", example = "경기 성남시 분당구 백현동")
    val address: String? = null,
    @field:Schema(description = "위도 (33~39)", example = "37.4012")
    val lat: Double? = null,
    @field:Schema(description = "경도 (124~133)", example = "127.1082")
    val lng: Double? = null,
    @field:Schema(description = "보증금 (만원, 0 이상)", example = "30000")
    val depositWan: Int? = null,
    @field:Schema(description = "월세 (만원, 0 이상)", example = "0")
    val rentWan: Int? = null,
    @field:Schema(description = "관리비 (만원, 0 이상). 생략하면 0", example = "15")
    val feeWan: Int? = null,
    @field:Schema(description = "주거 점수 (0~5). 없으면 주거 항목을 빼고 가중치를 재정규화한다", example = "4.0")
    val homeScore: Double? = null,
    @field:Schema(description = "메모 (2000자 이내)", example = "남향, 2024년 준공")
    val memo: String? = null,
    @field:Schema(description = "정렬 순서. 생략하면 0", example = "0")
    val sortOrder: Int? = null,
)
