package com.scoophub.home.dto

import com.fasterxml.jackson.annotation.JsonInclude
import com.scoophub.home.entity.HomeNoteEntity
import com.scoophub.home.vo.HomeNoteDetail
import com.scoophub.home.vo.HomeNoteSummary
import com.scoophub.home.vo.HomeSettings
import io.swagger.v3.oas.annotations.media.Schema
import java.time.Instant

/** 노트 설정의 유효값 — 저장되지 않은 키는 기본값이다 */
data class HomeSettingsResponse(
    @field:Schema(description = "자차 연비 (km/L)", example = "12.0")
    val fuelEfficiency: Double,
    @field:Schema(description = "유류비 (원/L)", example = "1750")
    val fuelPrice: Int,
) {
    companion object {
        fun from(settings: HomeSettings) = HomeSettingsResponse(
            fuelEfficiency = settings.fuelEfficiency,
            fuelPrice = settings.fuelPrice,
        )
    }
}

/** 응답의 선택 필드(last_opened_at)는 값이 없어도 키를 null 로 실어 준다 — PATCH 로 지웠을 때 사라지지 않게 */
@JsonInclude(JsonInclude.Include.ALWAYS)
data class HomeNoteResponse(
    @field:Schema(description = "노트 ID", example = "1")
    val id: Long,
    @field:Schema(description = "제목", example = "2026년 겨울 이사")
    val title: String,
    @field:Schema(description = "자차 연비·유류비의 유효값")
    val settings: HomeSettingsResponse,
    @field:Schema(description = "노트를 연 가장 최근 시각. 최근 14일 안에 연 노트만 출근 슬롯을 잰다", example = "2026-12-14T23:30:00Z")
    val lastOpenedAt: Instant?,
    @field:Schema(description = "목적지 수", example = "2")
    val destinationCount: Int,
    @field:Schema(description = "후보지 수", example = "3")
    val candidateCount: Int,
) {
    companion object {
        fun from(summary: HomeNoteSummary) = HomeNoteResponse(
            id = requireNotNull(summary.note.id),
            title = summary.note.title,
            settings = HomeSettingsResponse.from(HomeSettings.from(summary.note.settings)),
            lastOpenedAt = summary.note.lastOpenedAt,
            destinationCount = summary.destinationCount,
            candidateCount = summary.candidateCount,
        )

        /** 방금 만든 노트 — 목적지·후보지가 아직 없다 */
        fun ofNew(note: HomeNoteEntity) = from(HomeNoteSummary(note = note, destinationCount = 0, candidateCount = 0))
    }
}

data class HomeNoteDetailResponse(
    @field:Schema(description = "노트")
    val note: HomeNoteResponse,
    @field:Schema(description = "목적지 (id 순)")
    val destinations: List<HomeDestinationResponse>,
    @field:Schema(description = "후보지 (id 순)")
    val candidates: List<HomeCandidateResponse>,
    @field:Schema(description = "구간별 통계 — 후보지 × 켜진 목적지 (후보지·목적지 id 순)")
    val stats: List<HomeLegStatResponse>,
) {
    companion object {
        fun from(detail: HomeNoteDetail) = HomeNoteDetailResponse(
            note = HomeNoteResponse.from(
                HomeNoteSummary(
                    note = detail.note,
                    destinationCount = detail.destinations.size,
                    candidateCount = detail.candidates.size,
                ),
            ),
            destinations = detail.destinations.map { HomeDestinationResponse.from(it) },
            candidates = detail.candidates.map { HomeCandidateResponse.from(it) },
            stats = detail.stats.map { HomeLegStatResponse.from(it) },
        )
    }
}
