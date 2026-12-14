package com.scoophub.home.dto

import com.fasterxml.jackson.annotation.JsonInclude
import com.scoophub.home.entity.HomeCandidateEntity
import io.swagger.v3.oas.annotations.media.Schema

/** 응답의 선택 필드(주거 점수)는 값이 없어도 키를 null 로 실어 준다 — PATCH 로 지웠을 때 사라지지 않게 */
@JsonInclude(JsonInclude.Include.ALWAYS)
data class HomeCandidateResponse(
    @field:Schema(description = "후보지 ID", example = "1")
    val id: Long,
    @field:Schema(description = "노트 ID", example = "1")
    val noteId: Long,
    @field:Schema(description = "이름", example = "판교 백현동 아파트")
    val name: String,
    @field:Schema(
        description = "종류 코드 — APARTMENT 아파트 · VILLA 빌라·다세대 · OFFICETEL 오피스텔 · DETACHED 단독주택 · TOWN 동네",
        example = "APARTMENT",
    )
    val kind: String,
    @field:Schema(description = "장소 검색에서 고른 이름. 직접 넣었으면 비어 있다", example = "백현동 힐스테이트")
    val placeName: String,
    @field:Schema(description = "주소", example = "경기 성남시 분당구 백현동")
    val address: String,
    @field:Schema(description = "위도 (WGS84)", example = "37.4012")
    val lat: Double,
    @field:Schema(description = "경도 (WGS84)", example = "127.1082")
    val lng: Double,
    @field:Schema(description = "보증금 (만원)", example = "30000")
    val depositWan: Int,
    @field:Schema(description = "월세 (만원)", example = "0")
    val rentWan: Int,
    @field:Schema(description = "관리비 (만원)", example = "15")
    val feeWan: Int,
    @field:Schema(description = "주거 점수 (0~5). 없으면 주거 항목을 빼고 가중치를 재정규화한다", example = "4.0")
    val homeScore: Double?,
    @field:Schema(description = "메모", example = "남향, 2024년 준공")
    val memo: String,
    @field:Schema(description = "정렬 순서", example = "0")
    val sortOrder: Int,
) {
    companion object {
        fun from(candidate: HomeCandidateEntity) = HomeCandidateResponse(
            id = requireNotNull(candidate.id),
            noteId = candidate.noteId,
            name = candidate.name,
            kind = candidate.kind,
            placeName = candidate.placeName,
            address = candidate.address,
            lat = candidate.lat,
            lng = candidate.lng,
            depositWan = candidate.depositWan,
            rentWan = candidate.rentWan,
            feeWan = candidate.feeWan,
            homeScore = candidate.homeScore,
            memo = candidate.memo,
            sortOrder = candidate.sortOrder,
        )
    }
}
