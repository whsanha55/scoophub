package com.scoophub.home.vo

/** V55 subway_stations — 검색용 역 (환승역도 하나) */
data class HomeSubwayStationRow(val id: Long, val name: String, val lat: Double, val lng: Double)

/** V55 subway_station_nodes + subway_lines — 노선별 역과 그 노선의 이름·배차 간격 */
data class HomeSubwayNodeRow(val id: Long, val stationId: Long, val lineName: String, val headwaySeconds: Int)

/** V55 subway_edges — 열차 이동(ride) 또는 환승 도보(transfer) 한 방향. [isFallback]: 환승 CSV 에 없는 방향이라 채운 환승 구간 */
data class HomeSubwayEdgeRow(
    val fromNodeId: Long,
    val toNodeId: Long,
    val transfer: Boolean,
    val durationSeconds: Int,
    val isFallback: Boolean = false,
)

/** 점에서 가까운 역과 직선거리(m) */
data class HomeNearStation(val station: HomeSubwayStationRow, val distanceM: Double)

/**
 * 역 → 역 최단 경로 — 대기(탈 때·갈아탈 때 배차 절반)를 넣은 초, 환승 횟수, 탄 구간(노선별, 탄 순서).
 * [fallbackTransfer]: 경로에 기본값 환승 구간을 지났다
 */
data class HomeSubwayRide(
    val seconds: Int,
    val transfers: Int,
    val legs: List<HomeRideLeg> = emptyList(),
    val fallbackTransfer: Boolean = false,
)

/** 한 노선을 탄 구간 — [line] 노선으로 [fromStation] 에서 타 [stops] 개 역을 가서 [toStation] 에서 내린다 */
data class HomeRideLeg(val line: String, val fromStation: String, val toStation: String, val stops: Int)
