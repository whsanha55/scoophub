package com.scoophub.home.repository

import com.scoophub.home.vo.HomeSubwayEdgeRow
import com.scoophub.home.vo.HomeSubwayNodeRow
import com.scoophub.home.vo.HomeSubwayStationRow
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository

/** 지하철 그래프(#382, V55) 전체 — 역 654·노드 1062·구간 3404 규모라 한 번에 읽는다 */
@Repository
class HomeSubwayQueryRepository(private val jdbcClient: JdbcClient) {

    fun findStations(): List<HomeSubwayStationRow> = jdbcClient.sql(
        """
        SELECT id, name, lat, lng
        FROM subway_stations
        """,
    )
        .query { rs, _ ->
            HomeSubwayStationRow(rs.getLong("id"), rs.getString("name"), rs.getDouble("lat"), rs.getDouble("lng"))
        }
        .list()

    fun findNodes(): List<HomeSubwayNodeRow> = jdbcClient.sql(
        """
        SELECT n.id, n.station_id, l.name AS line_name, l.headway_seconds
        FROM subway_station_nodes n
        JOIN subway_lines l ON l.id = n.line_id
        """,
    )
        .query { rs, _ ->
            HomeSubwayNodeRow(
                id = rs.getLong("id"),
                stationId = rs.getLong("station_id"),
                lineName = rs.getString("line_name"),
                headwaySeconds = rs.getInt("headway_seconds"),
            )
        }
        .list()

    fun findEdges(): List<HomeSubwayEdgeRow> = jdbcClient.sql(
        """
        SELECT from_node_id, to_node_id, kind, duration_seconds, is_fallback
        FROM subway_edges
        """,
    )
        .query { rs, _ ->
            HomeSubwayEdgeRow(
                fromNodeId = rs.getLong("from_node_id"),
                toNodeId = rs.getLong("to_node_id"),
                transfer = rs.getString("kind") == KIND_TRANSFER,
                durationSeconds = rs.getInt("duration_seconds"),
                isFallback = rs.getBoolean("is_fallback"),
            )
        }
        .list()

    companion object {
        private const val KIND_TRANSFER = "transfer"
    }
}
