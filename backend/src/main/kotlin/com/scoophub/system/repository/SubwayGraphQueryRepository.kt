package com.scoophub.system.repository

import com.scoophub.system.vo.SubwayGraphStatsRow
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository

/** 지하철 그래프(V55 `subway_*`) 집계 — 자가진단이 읽기만 한다 */
@Repository
class SubwayGraphQueryRepository(private val jdbc: JdbcClient) {

    /**
     * 규모(역·역-노선 노드·구간)와 무결성(고립 노드, 기본값 환승 비율의 재료)을 한 문장으로 센다 —
     * 한 스냅샷에서 나와야 항목끼리 어긋나지 않는다.
     * 고립 노드는 from·to 어느 쪽에도 구간이 없는 노드다. 한쪽만 보면 한 방향으로만 이어진 노선의 끝 노드를 틀리게 센다.
     */
    fun stats(): SubwayGraphStatsRow = jdbc.sql(
        """
        SELECT
            (SELECT count(*) FROM subway_stations) AS stations,
            (SELECT count(*) FROM subway_station_nodes) AS station_nodes,
            (SELECT count(*) FROM subway_edges) AS edges,
            (SELECT count(*) FROM subway_edges WHERE kind = :transfer) AS transfer_edges,
            (SELECT count(*) FROM subway_edges WHERE kind = :transfer AND is_fallback) AS fallback_transfer_edges,
            (SELECT count(*) FROM subway_station_nodes n
             WHERE NOT EXISTS (SELECT 1 FROM subway_edges e WHERE e.from_node_id = n.id)
               AND NOT EXISTS (SELECT 1 FROM subway_edges e WHERE e.to_node_id = n.id)) AS isolated_nodes
        """.trimIndent(),
    )
        .param("transfer", KIND_TRANSFER)
        .query { rs, _ ->
            SubwayGraphStatsRow(
                stations = rs.getLong("stations"),
                stationNodes = rs.getLong("station_nodes"),
                edges = rs.getLong("edges"),
                transferEdges = rs.getLong("transfer_edges"),
                fallbackTransferEdges = rs.getLong("fallback_transfer_edges"),
                isolatedNodes = rs.getLong("isolated_nodes"),
            )
        }
        .single()

    companion object {
        private const val KIND_TRANSFER = "transfer"
    }
}
