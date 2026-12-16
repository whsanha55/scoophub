package com.scoophub.system.vo

/**
 * 지하철 그래프(V55 `subway_*`) 집계 한 행 — 자가진단이 규모·무결성 기준과 비교한다.
 * [isolatedNodes] 는 어느 방향으로도 구간이 없는 역-노선 노드 수다.
 */
data class SubwayGraphStatsRow(
    val stations: Long,
    val stationNodes: Long,
    val edges: Long,
    val transferEdges: Long,
    val fallbackTransferEdges: Long,
    val isolatedNodes: Long,
)
