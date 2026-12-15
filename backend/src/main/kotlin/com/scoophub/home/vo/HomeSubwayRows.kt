package com.scoophub.home.vo

/** V55 subway_stations — 검색용 역 (환승역도 하나) */
data class HomeSubwayStationRow(val id: Long, val name: String, val lat: Double, val lng: Double)

/** V55 subway_station_nodes + subway_lines — 노선별 역과 그 노선의 이름·배차 간격 */
data class HomeSubwayNodeRow(val id: Long, val stationId: Long, val lineName: String, val headwaySeconds: Int)

/** V55 subway_edges — 열차 이동(ride) 또는 환승 도보(transfer) 한 방향 */
data class HomeSubwayEdgeRow(val fromNodeId: Long, val toNodeId: Long, val transfer: Boolean, val durationSeconds: Int)

/** 점에서 가까운 역과 직선거리(m) */
data class HomeNearStation(val station: HomeSubwayStationRow, val distanceM: Double)

/** 역 → 역 최단 경로 — 대기(탈 때·갈아탈 때 배차 절반)를 넣은 초와 환승 횟수 */
data class HomeSubwayRide(val seconds: Int, val transfers: Int)
