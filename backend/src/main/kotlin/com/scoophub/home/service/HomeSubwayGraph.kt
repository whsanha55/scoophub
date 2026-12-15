package com.scoophub.home.service

import com.scoophub.home.repository.HomeSubwayQueryRepository
import com.scoophub.home.vo.HomeNearStation
import com.scoophub.home.vo.HomeSubwayEdgeRow
import com.scoophub.home.vo.HomeSubwayNodeRow
import com.scoophub.home.vo.HomeSubwayRide
import com.scoophub.home.vo.HomeSubwayStationRow
import org.springframework.stereotype.Component
import java.util.PriorityQueue
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * 수도권 지하철 그래프(#382) — 가까운 역 찾기와 역 → 역 최단 경로.
 * 노드는 노선별 역이다. 출발역의 노드에 탈 때 그 노선 배차 간격의 절반을, 환승 구간을 지날 때 갈아탈 노선 배차의 절반을 기다린다고 본다
 */
class HomeSubwayGraph(
    val stations: List<HomeSubwayStationRow>,
    nodes: List<HomeSubwayNodeRow>,
    edges: List<HomeSubwayEdgeRow>,
) {
    private val nodeIndex: Map<Long, Int> = nodes.withIndex().associate { (i, node) -> node.id to i }
    private val nodeStation: LongArray = LongArray(nodes.size) { nodes[it].stationId }
    private val halfHeadway: IntArray = IntArray(nodes.size) { nodes[it].headwaySeconds / 2 }
    private val nodesOfStation: Map<Long, List<Int>> = nodes.indices.groupBy { nodes[it].stationId }
    private val outgoing: List<List<HomeSubwayEdgeRow>> =
        edges.groupBy { it.fromNodeId }.let { byFrom -> nodes.map { byFrom[it.id].orEmpty() } }

    fun isEmpty(): Boolean = stations.isEmpty()

    /** 직선거리로 가까운 역 [count] 개 (가까운 순) */
    fun nearestStations(lat: Double, lng: Double, count: Int): List<HomeNearStation> = stations
        .map { HomeNearStation(it, distanceM(lat, lng, it.lat, it.lng)) }
        .sortedBy { it.distanceM }
        .take(count)

    /**
     * [fromStationId] 에서 모든 역까지 최단 경로 (Dijkstra). 출발역 자신은 0초·환승 0회, 닿지 않는 역은 결과에 없다.
     * 같은 시간이면 환승이 적은 경로를 고른다
     */
    fun ridesFrom(fromStationId: Long): Map<Long, HomeSubwayRide> {
        val seconds = IntArray(nodeStation.size) { Int.MAX_VALUE }
        val transfers = IntArray(nodeStation.size)
        val queue = PriorityQueue<IntArray>(compareBy<IntArray> { it[0] }.thenBy { it[1] })
        for (node in nodesOfStation[fromStationId].orEmpty()) {
            seconds[node] = halfHeadway[node]
            queue.add(intArrayOf(seconds[node], 0, node))
        }
        while (queue.isNotEmpty()) {
            val (cost, changes, node) = queue.poll()
            if (cost > seconds[node] || (cost == seconds[node] && changes > transfers[node])) continue
            for (edge in outgoing[node]) {
                val next = nodeIndex[edge.toNodeId] ?: continue
                val nextCost = cost + edge.durationSeconds + if (edge.transfer) halfHeadway[next] else 0
                val nextChanges = changes + if (edge.transfer) 1 else 0
                if (nextCost < seconds[next] || (nextCost == seconds[next] && nextChanges < transfers[next])) {
                    seconds[next] = nextCost
                    transfers[next] = nextChanges
                    queue.add(intArrayOf(nextCost, nextChanges, next))
                }
            }
        }
        val rides = mutableMapOf<Long, HomeSubwayRide>()
        for (node in seconds.indices) {
            if (seconds[node] == Int.MAX_VALUE) continue
            val station = nodeStation[node]
            val ride = HomeSubwayRide(seconds[node], transfers[node])
            val best = rides[station]
            if (best == null || compareValuesBy(ride, best, { it.seconds }, { it.transfers }) < 0) rides[station] = ride
        }
        rides[fromStationId] = HomeSubwayRide(0, 0)
        return rides
    }

    companion object {
        private const val EARTH_RADIUS_M = 6_371_000.0

        /** 두 좌표 사이 직선거리(m) — 하버사인 */
        fun distanceM(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
            val dLat = Math.toRadians(lat2 - lat1)
            val dLng = Math.toRadians(lng2 - lng1)
            val a = sin(dLat / 2).pow(2) +
                cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLng / 2).pow(2)
            return 2 * EARTH_RADIUS_M * asin(sqrt(a))
        }
    }
}

/**
 * 그래프를 한 번 읽어 둔다 — 데이터는 운영 DB에 손으로 한 번 넣는 정적 기준 데이터다(#382 load.sql).
 * 비어 있으면 담아 두지 않고 다음 요청에서 다시 읽는다(데이터를 넣기 전에 띄운 서버)
 */
@Component
class HomeSubwayGraphLoader(private val subwayQueryRepository: HomeSubwayQueryRepository) {
    // ponytail: 데이터를 다시 넣으면 재시작해야 반영된다 — 자주 바뀌면 갱신 API 를 둔다
    @Volatile
    private var cached: HomeSubwayGraph? = null

    fun graph(): HomeSubwayGraph = cached ?: HomeSubwayGraph(
        stations = subwayQueryRepository.findStations(),
        nodes = subwayQueryRepository.findNodes(),
        edges = subwayQueryRepository.findEdges(),
    ).also { if (!it.isEmpty()) cached = it }
}
