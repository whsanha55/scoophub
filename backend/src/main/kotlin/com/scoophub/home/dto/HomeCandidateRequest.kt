package com.scoophub.home.dto

import io.swagger.v3.oas.annotations.media.Schema

/**
 * 후보지 등록·변경 요청.
 * POST: name·lat·lng 필수, 나머지는 생략하면 기본값.
 * PATCH: 보내지 않은 키는 바꾸지 않는다. 없을 수 없는 값을 null 로 보내면 400 이다
 */
data class HomeCandidateRequest(
    @field:Schema(description = "이름 (1~100자)", example = "판교 백현동 아파트")
    val name: String? = null,
    @field:Schema(description = "장소 검색에서 고른 이름 (200자 이내)", example = "백현동 힐스테이트")
    val placeName: String? = null,
    @field:Schema(description = "주소 (200자 이내)", example = "경기 성남시 분당구 백현동")
    val address: String? = null,
    @field:Schema(description = "위도 (33~39)", example = "37.4012")
    val lat: Double? = null,
    @field:Schema(description = "경도 (124~133)", example = "127.1082")
    val lng: Double? = null,
    @field:Schema(description = "메모 (2000자 이내)", example = "남향, 2024년 준공")
    val memo: String? = null,
    @field:Schema(description = "정렬 순서. 생략하면 0", example = "0")
    val sortOrder: Int? = null,
)
