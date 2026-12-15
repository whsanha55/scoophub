package com.scoophub.home.dto

import com.fasterxml.jackson.annotation.JsonInclude
import com.scoophub.home.vo.HomeAccess
import com.scoophub.home.vo.HomeCellTime
import com.scoophub.home.vo.HomeNearStation
import com.scoophub.home.vo.HomeTimetable
import io.swagger.v3.oas.annotations.media.Schema

/** 초를 분으로 반올림한다 */
private fun minutesOf(seconds: Int): Int = (seconds + 30) / 60

data class HomeStationResponse(
    @field:Schema(description = "역 ID (subway_stations)", example = "150")
    val id: Long,
    @field:Schema(description = "역 이름", example = "성수")
    val name: String,
    @field:Schema(description = "점에서 역까지 직선거리 (m)", example = "420")
    val distanceM: Int,
) {
    companion object {
        fun from(near: HomeNearStation) =
            HomeStationResponse(near.station.id, near.station.name, near.distanceM.toInt())
    }
}

data class HomeAccessResponse(
    @field:Schema(description = "가장 가까운 역 (직선거리)")
    val station: HomeStationResponse,
    @field:Schema(description = "점 ↔ 역 시간 (분)", example = "6")
    val minutes: Int,
    @field:Schema(
        description = "잰 방법 — WALK 카카오 도보 · TRANSIT 카카오 대중교통(역이 1.2km 넘게 멂) · ESTIMATE 직선 공식 추정(실패·쿼터 소진)",
        example = "WALK",
    )
    val method: String,
) {
    companion object {
        fun from(access: HomeAccess) =
            HomeAccessResponse(HomeStationResponse.from(access.station), minutesOf(access.seconds), access.method.name)
    }
}

data class HomePinAccessResponse(
    @field:Schema(description = "후보지(핀) ID", example = "1")
    val candidateId: Long,
    val access: HomeAccessResponse,
    @field:Schema(description = "참고용 역 — 두 번째부터 네 번째로 가까운 역. 접근은 공식으로만 추정한다")
    val alternatives: List<HomeStationResponse>,
)

data class HomeDestinationAccessResponse(
    @field:Schema(description = "목적지 ID", example = "1")
    val destinationId: Long,
    val access: HomeAccessResponse,
)

data class HomeAlternativeTimeResponse(
    @field:Schema(description = "참고용 역 ID", example = "151")
    val stationId: Long,
    @field:Schema(description = "그 역으로 갔을 때 전체 시간 (분, 추정)", example = "31")
    val minutes: Int,
    @field:Schema(description = "기본 경로보다 빠른가", example = "false")
    val faster: Boolean,
)

/** 지하철로 이어지지 않는 칸은 시간·환승이 null 이다 — 키는 남긴다 */
@JsonInclude(JsonInclude.Include.ALWAYS)
data class HomeCellTimeResponse(
    @field:Schema(description = "후보지(핀) ID", example = "1")
    val candidateId: Long,
    @field:Schema(description = "목적지 ID", example = "1")
    val destinationId: Long,
    @field:Schema(description = "전체 시간 (분) — 핀 접근 + 승강장 2분 + 역→역 + 승강장 2분 + 목적지 접근", example = "34")
    val minutes: Int?,
    @field:Schema(description = "역→역 시간 (분, 대기 포함)", example = "22")
    val subwayMinutes: Int?,
    @field:Schema(description = "환승 횟수", example = "1")
    val transfers: Int?,
    @field:Schema(description = "양 끝 접근 중 하나라도 공식 추정이면 true", example = "false")
    val estimated: Boolean,
    val alternatives: List<HomeAlternativeTimeResponse>,
) {
    companion object {
        fun from(cell: HomeCellTime) = HomeCellTimeResponse(
            candidateId = cell.candidateId,
            destinationId = cell.destinationId,
            minutes = cell.seconds?.let(::minutesOf),
            subwayMinutes = cell.ride?.let { minutesOf(it.seconds) },
            transfers = cell.ride?.transfers,
            estimated = cell.estimated,
            alternatives = cell.alternatives.map {
                HomeAlternativeTimeResponse(it.stationId, minutesOf(it.seconds), it.faster)
            },
        )
    }
}

data class HomeTimetableResponse(
    @field:Schema(description = "후보지(핀)마다 가장 가까운 역 접근과 참고용 역 (id 순)")
    val pins: List<HomePinAccessResponse>,
    @field:Schema(description = "켜진 목적지마다 가장 가까운 역 접근 (id 순)")
    val destinations: List<HomeDestinationAccessResponse>,
    @field:Schema(description = "후보지 × 켜진 목적지 칸")
    val cells: List<HomeCellTimeResponse>,
) {
    companion object {
        fun from(timetable: HomeTimetable) = HomeTimetableResponse(
            pins = timetable.pins.map { pin ->
                HomePinAccessResponse(
                    candidateId = pin.candidateId,
                    access = HomeAccessResponse.from(pin.access),
                    alternatives = pin.alternatives.map { HomeStationResponse.from(it) },
                )
            },
            destinations = timetable.destinations.map {
                HomeDestinationAccessResponse(it.destinationId, HomeAccessResponse.from(it.access))
            },
            cells = timetable.cells.map { HomeCellTimeResponse.from(it) },
        )
    }
}
