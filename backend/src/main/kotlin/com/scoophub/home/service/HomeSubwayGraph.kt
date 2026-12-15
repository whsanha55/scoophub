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
 * 노드는 노선별 역이다. 출발역의 노드에 탈 때 그 노선 배차 간격의 절반을, 환승 구간을 지날 때 갈아탈 노선 배차의 절반을 기다린다고 본다.
 * 같은 노선 안에서 갈래가 나뉘는 역([BRANCH_TURNS])은 노드를 갈래별로 나눠, 직통이 없는 갈래 사이를 환승으로 잇는다
 */
class HomeSubwayGraph(
    val stations: List<HomeSubwayStationRow>,
    rawNodes: List<HomeSubwayNodeRow>,
    rawEdges: List<HomeSubwayEdgeRow>,
) {
    private val split = splitBranches(stations, rawNodes, rawEdges)
    private val nodes = split.first
    private val edges = split.second
    private val nodeIndex: Map<Long, Int> = nodes.withIndex().associate { (i, node) -> node.id to i }
    private val nodeStation: LongArray = LongArray(nodes.size) { nodes[it].stationId }
    private val halfHeadway: IntArray = IntArray(nodes.size) { nodes[it].headwaySeconds / 2 }
    private val nodesOfStation: Map<Long, List<Int>> = nodes.indices.groupBy { nodes[it].stationId }
    private val outgoing: List<List<HomeSubwayEdgeRow>> =
        edges.groupBy { it.fromNodeId }.let { byFrom -> nodes.map { byFrom[it.id].orEmpty() } }

    /** 데이터를 넣는 도중(역만 있고 노드·구간이 없음)도 빈 그래프로 본다 */
    fun isEmpty(): Boolean = stations.isEmpty() || nodes.isEmpty() || edges.isEmpty()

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

        /**
         * 같은 노선 안에서 갈래가 나뉘는 역 — (갈라지는 역, 갈래 A 쪽 옆 역, 갈래 B 쪽 옆 역). A ↔ B 는 직통 열차가 없어 갈아탄다.
         * 노드가 노선별 역이라 데이터만으로는 갈래를 구분하지 못한다 (#387). 2호선 성수·신정지선은 데이터에서 이미 다른 노선이다.
         * ponytail: 손으로 적은 목록이다 — 노선이 늘면 build.py 에서 갈래를 노선으로 나누는 쪽으로 옮긴다
         */
        val BRANCH_TURNS = listOf(
            Triple("구로", "구일", "가산디지털단지"), // 1호선 경인선 ↔ 경부선
            Triple("금천구청", "석수", "광명"), // 1호선 경부선 ↔ 광명셔틀
            Triple("병점", "세마", "서동탄"), // 1호선 천안 방면 ↔ 서동탄
            Triple("강동", "길동", "둔촌동"), // 5호선 하남 방면 ↔ 마천 방면
            Triple("가좌", "홍대입구", "신촌"), // 경의중앙선 용산 방면 ↔ 서울역 방면
            Triple("상봉", "중랑", "광운대"), // 경춘선 청량리 방면 ↔ 광운대
        )

        /**
         * 갈라지는 역의 노드 J 를 J(갈래 B 를 뺀 쪽)와 J'(갈래 A 를 뺀 쪽)로 나눈다. J ↔ J' 는 0초 환승이라
         * A → B 로 가면 J' 노선 배차 절반을 기다리고 환승 1회가 붙는다. 다른 구간(본선·다른 노선 환승)은 둘 다에 잇는다
         */
        private fun splitBranches(
            stations: List<HomeSubwayStationRow>,
            nodes: List<HomeSubwayNodeRow>,
            edges: List<HomeSubwayEdgeRow>,
        ): Pair<List<HomeSubwayNodeRow>, List<HomeSubwayEdgeRow>> {
            val stationOf = nodes.associate { it.id to it.stationId }
            val nameOf = stations.associate { it.id to it.name }
            val outNodes = nodes.toMutableList()
            var outEdges = edges
            var nextId = (nodes.maxOfOrNull { it.id } ?: 0) + 1
            for ((junction, armA, armB) in BRANCH_TURNS) {
                for (node in nodes.filter { nameOf[it.stationId] == junction }) {
                    fun rideNeighbor(arm: String) = outEdges.firstOrNull {
                        !it.transfer && it.fromNodeId == node.id && nameOf[stationOf[it.toNodeId]] == arm
                    }?.toNodeId
                    val a = rideNeighbor(armA) ?: continue
                    val b = rideNeighbor(armB) ?: continue
                    val twin = node.copy(id = nextId++)
                    outNodes += twin
                    outEdges = outEdges.flatMap { e ->
                        when {
                            e.fromNodeId == node.id && e.toNodeId == b -> listOf(e.copy(fromNodeId = twin.id))
                            e.fromNodeId == b && e.toNodeId == node.id -> listOf(e.copy(toNodeId = twin.id))
                            e.fromNodeId == node.id && e.toNodeId != a -> listOf(e, e.copy(fromNodeId = twin.id))
                            e.toNodeId == node.id && e.fromNodeId != a -> listOf(e, e.copy(toNodeId = twin.id))
                            else -> listOf(e)
                        }
                    } + HomeSubwayEdgeRow(node.id, twin.id, true, 0) + HomeSubwayEdgeRow(twin.id, node.id, true, 0)
                }
            }
            return outNodes to outEdges
        }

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
        rawNodes = subwayQueryRepository.findNodes(),
        rawEdges = subwayQueryRepository.findEdges(),
    ).also { if (!it.isEmpty()) cached = it }
}
