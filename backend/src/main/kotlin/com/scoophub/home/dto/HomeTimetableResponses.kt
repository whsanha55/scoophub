package com.scoophub.home.dto

import com.fasterxml.jackson.annotation.JsonInclude
import com.scoophub.home.vo.HomeAccess
import com.scoophub.home.vo.HomeCellTime
import com.scoophub.home.vo.HomeNearStation
import com.scoophub.home.vo.HomePointAccess
import com.scoophub.home.vo.HomeRideLeg
import com.scoophub.home.vo.HomeTimetable
import com.scoophub.home.vo.minutesOf
import io.swagger.v3.oas.annotations.media.Schema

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
    @field:Schema(description = "역과 점에서의 직선거리")
    val station: HomeStationResponse,
    @field:Schema(description = "점 ↔ 역 시간 (분)", example = "6")
    val minutes: Int,
    @field:Schema(
        description = "잰 방법 — WALK 카카오 도보 · TRANSIT 카카오 대중교통(역이 1.2km 넘게 멂) · " +
            "ESTIMATE 직선 공식 추정(두 번째부터의 후보 역, 카카오 실패·쿼터 소진)",
        example = "WALK",
    )
    val method: String,
) {
    companion object {
        fun from(access: HomeAccess) =
            HomeAccessResponse(HomeStationResponse.from(access.station), minutesOf(access.seconds), access.method.name)
    }
}

data class HomePointAccessResponse(
    @field:Schema(description = "후보 역 (가까운 순). 첫 번째는 가장 가까운 역으로 카카오로 재고, 나머지는 1.2km 안의 역으로 공식 추정")
    val candidates: List<HomeAccessResponse>,
) {
    companion object {
        fun from(access: HomePointAccess) =
            HomePointAccessResponse(access.candidates.map { HomeAccessResponse.from(it) })
    }
}

data class HomeRideLegResponse(
    @field:Schema(description = "노선 이름", example = "2호선")
    val line: String,
    @field:Schema(description = "탄 역", example = "신림")
    val fromStation: String,
    @field:Schema(description = "내린 역 (다음 구간이 있으면 환승역)", example = "강남")
    val toStation: String,
    @field:Schema(description = "지나간 역 수", example = "8")
    val stops: Int,
) {
    companion object {
        fun from(leg: HomeRideLeg) = HomeRideLegResponse(leg.line, leg.fromStation, leg.toStation, leg.stops)
    }
}

/** 지하철로 이어지지 않는 칸은 시간·환승이 null 이다 — 키는 남긴다 */
@JsonInclude(JsonInclude.Include.ALWAYS)
data class HomeCellTimeResponse(
    @field:Schema(
        description = "전체 시간 (분) — 핀 접근 + 승강장 2분 + 역→역 + 승강장 2분 + 목적지 접근. 양 끝 후보 역 중 가장 빠른 조합",
        example = "34",
    )
    val minutes: Int?,
    @field:Schema(description = "역→역 시간 (분, 대기 포함)", example = "22")
    val subwayMinutes: Int?,
    @field:Schema(description = "환승 횟수 (같은 노선 일반 ↔ 급행은 세지 않는다)", example = "1")
    val transfers: Int?,
    @field:Schema(description = "탄 구간 (탄 순서). 같은 역이거나 이어지지 않으면 빈 목록")
    val legs: List<HomeRideLegResponse>,
    @field:Schema(
        description = "추정 여부 — 고른 양 끝 접근 중 하나라도 공식 추정이거나, 같은 역이라 점 ↔ 점 직선 추정을 썼거나, " +
            "경로가 기본값 환승 구간(환승 CSV 에 없는 방향)을 지나면 true",
        example = "false",
    )
    val estimated: Boolean,
    @field:Schema(description = "핀 → 탄 역 (이어지지 않으면 가장 가까운 역)")
    val start: HomeAccessResponse,
    @field:Schema(description = "내린 역 → 목적지 (이어지지 않으면 가장 가까운 역)")
    val end: HomeAccessResponse,
) {
    companion object {
        fun from(cell: HomeCellTime) = HomeCellTimeResponse(
            minutes = cell.seconds?.let(::minutesOf),
            subwayMinutes = cell.ride?.let { minutesOf(it.seconds) },
            transfers = cell.ride?.transfers,
            legs = cell.ride?.legs.orEmpty().map { HomeRideLegResponse.from(it) },
            estimated = cell.estimated,
            start = HomeAccessResponse.from(cell.start),
            end = HomeAccessResponse.from(cell.end),
        )
    }
}

data class HomeTimetableResponse(
    @field:Schema(description = "핀마다 후보 역 접근 (요청 순서)")
    val pins: List<HomePointAccessResponse>,
    @field:Schema(description = "목적지마다 후보 역 접근 (요청 순서)")
    val destinations: List<HomePointAccessResponse>,
    @field:Schema(description = "칸 — cells[i][j] 는 핀 i → 목적지 j")
    val cells: List<List<HomeCellTimeResponse>>,
) {
    companion object {
        fun from(timetable: HomeTimetable) = HomeTimetableResponse(
            pins = timetable.pins.map { HomePointAccessResponse.from(it) },
            destinations = timetable.destinations.map { HomePointAccessResponse.from(it) },
            cells = timetable.cells.map { row -> row.map { HomeCellTimeResponse.from(it) } },
        )
    }
}
