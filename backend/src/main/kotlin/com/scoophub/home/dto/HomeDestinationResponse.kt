package com.scoophub.home.dto

import com.fasterxml.jackson.annotation.JsonFormat
import com.fasterxml.jackson.annotation.JsonInclude
import com.scoophub.home.entity.HomeDestinationEntity
import io.swagger.v3.oas.annotations.media.Schema
import java.time.LocalTime

/** 응답의 선택 필드(최대 허용 시간·주차비)는 값이 없어도 키를 null 로 실어 준다 — PATCH 로 지웠을 때 사라지지 않게 */
@JsonInclude(JsonInclude.Include.ALWAYS)
data class HomeDestinationResponse(
    @field:Schema(description = "목적지 ID", example = "1")
    val id: Long,
    @field:Schema(description = "노트 ID", example = "1")
    val noteId: Long,
    @field:Schema(description = "이름", example = "회사")
    val name: String,
    @field:Schema(description = "장소 검색에서 고른 이름. 직접 넣었으면 비어 있다", example = "판교테크노밸리")
    val placeName: String,
    @field:Schema(description = "주소", example = "경기 성남시 분당구 판교역로 166")
    val address: String,
    @field:Schema(description = "위도 (WGS84)", example = "37.3948")
    val lat: Double,
    @field:Schema(description = "경도 (WGS84)", example = "127.1116")
    val lng: Double,
    @field:Schema(description = "주당 방문 횟수", example = "5")
    val visitsPerWeek: Int,
    @field:JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "HH:mm")
    @field:Schema(description = "도착 시각 (KST)", example = "08:30")
    val arriveTime: LocalTime,
    @field:Schema(description = "편도 최대 허용 시간 (분). 없으면 감점 없음", example = "60")
    val maxMinutes: Int?,
    @field:Schema(description = "이동 수단 — TRANSIT | CAR", example = "TRANSIT")
    val mode: String,
    @field:Schema(description = "자차: 방문 1회 주차비 (원)", example = "3000")
    val parkingWon: Int?,
    @field:Schema(description = "측정·점수에 넣는지", example = "true")
    val enabled: Boolean,
    @field:Schema(description = "정렬 순서", example = "0")
    val sortOrder: Int,
) {
    companion object {
        fun from(destination: HomeDestinationEntity) = HomeDestinationResponse(
            id = requireNotNull(destination.id),
            noteId = destination.noteId,
            name = destination.name,
            placeName = destination.placeName,
            address = destination.address,
            lat = destination.lat,
            lng = destination.lng,
            visitsPerWeek = destination.visitsPerWeek,
            arriveTime = destination.arriveTime,
            maxMinutes = destination.maxMinutes,
            mode = destination.mode,
            parkingWon = destination.parkingWon,
            enabled = destination.enabled,
            sortOrder = destination.sortOrder,
        )
    }
}
