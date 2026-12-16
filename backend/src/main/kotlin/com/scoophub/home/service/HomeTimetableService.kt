package com.scoophub.home.service

import com.scoophub.home.enums.HomeApiKindEnum
import com.scoophub.home.repository.HomeApiUsageCommandRepository
import com.scoophub.home.vo.HomeAccess
import com.scoophub.home.vo.HomeAccessMethod
import com.scoophub.home.vo.HomeCellTime
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomePointAccess
import com.scoophub.home.vo.HomeSubwayRide
import com.scoophub.home.vo.HomeTimetable
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import kotlin.math.roundToInt

/**
 * 핀 × 목적지 시간표 계산 (#381 v1.1, #385). 접근 구간 측정(카카오)은 [com.scoophub.home.facade.HomeFacade] 가 하고,
 * 여기서는 지하철 그래프·카카오 일일 사용량과 칸 계산을 맡는다.
 *
 * 칸 = 핀 접근 + 승강장 + 역→역 + 승강장 + 목적지 접근. 트랜잭션은 걸지 않는다 — 사용량 예약은 한 문장으로 원자적이다
 */
@Service
class HomeTimetableService(
    private val graphLoader: HomeSubwayGraphLoader,
    private val usageCommandRepository: HomeApiUsageCommandRepository,
    private val clock: Clock,
) {
    /** 지하철 그래프. 데이터가 없으면 503 */
    fun graph(): HomeSubwayGraph = graphLoader.graph().also {
        if (it.isEmpty()) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, NO_SUBWAY_DATA)
    }

    /** 카카오를 부르기 전에 오늘(KST) 호출 수를 1 올린다 — 이미 일일 상한이면 false, 그때는 세지 않는다 */
    fun reserve(kind: HomeApiKindEnum): Boolean =
        usageCommandRepository.reserve(HomeKst.today(clock), kind.name, kind.dailyCap) != null

    fun timetable(
        graph: HomeSubwayGraph,
        pins: List<HomePointAccess>,
        destinations: List<HomePointAccess>,
    ): HomeTimetable {
        val ridesByStation = mutableMapOf<Long, Map<Long, HomeSubwayRide>>()
        fun ride(from: Long, to: Long): HomeSubwayRide? = ridesByStation.getOrPut(from) { graph.ridesFrom(from) }[to]

        val cells = pins.map { pin ->
            destinations.map { destination ->
                // 양 끝 후보 역의 모든 조합 중 전체 시간이 가장 짧은 것 — 같으면 환승이 적은 쪽, 그다음 가까운 역 순서
                val best = pin.candidates.flatMap { start ->
                    destination.candidates.mapNotNull { end ->
                        val from = start.station.station.id
                        val to = end.station.station.id
                        ride(from, to)?.let { Route(start, end, it, total(from, to, start.seconds, it, end.seconds)) }
                    }
                }.minWithOrNull(compareBy<Route> { it.seconds }.thenBy { it.ride.transfers })
                if (best == null) {
                    HomeCellTime(null, null, false, pin.candidates.first(), destination.candidates.first())
                } else {
                    cell(pin, destination, best)
                }
            }
        }
        return HomeTimetable(pins, destinations, cells)
    }

    private class Route(val start: HomeAccess, val end: HomeAccess, val ride: HomeSubwayRide, val seconds: Int)

    private fun cell(pin: HomePointAccess, destination: HomePointAccess, route: Route): HomeCellTime {
        var seconds = route.seconds
        // 접근을 공식으로 추정했거나, 경로가 기본값 환승 구간을 지나면 추정이다
        var estimated = route.start.method == HomeAccessMethod.ESTIMATE ||
            route.end.method == HomeAccessMethod.ESTIMATE ||
            route.ride.fallbackTransfer
        if (route.start.station.station.id == route.end.station.station.id) {
            // 같은 역이면 역을 거쳐 걷는 것보다 점 ↔ 점으로 바로 가는 게 짧을 수 있다
            val direct = estimateSeconds(
                HomeSubwayGraph.distanceM(pin.point.lat, pin.point.lng, destination.point.lat, destination.point.lng),
            )
            if (direct < seconds) {
                seconds = direct
                estimated = true
            }
        }
        return HomeCellTime(seconds, route.ride, estimated, route.start, route.end)
    }

    /** 승강장 상수는 지하철을 탈 때만 더한다 — 양 끝이 같은 역이면 역을 지나 걷기만 한다 */
    private fun total(from: Long, to: Long, startSeconds: Int, ride: HomeSubwayRide, endSeconds: Int): Int {
        val platform = if (from == to) 0 else PLATFORM_SECONDS * 2
        return startSeconds + platform + ride.seconds + endSeconds
    }

    companion object {
        /** 이 거리 안의 역은 걸어서, 더 먼 역은 대중교통으로 잰다 (#381) */
        const val WALK_LIMIT_M = 1_200.0

        /** 점마다 후보 역 수 — 가장 가까운 역과, [WALK_LIMIT_M] 안의 그다음 가까운 역들 */
        const val CANDIDATE_COUNT = 3

        /** 역 입구 ↔ 승강장 (출발역·도착역 각각) */
        const val PLATFORM_SECONDS = 120

        /** 직선 공식 — 우회 1.3배, 분당 65m (카카오 문서 예제 기준, #381) */
        private const val DETOUR = 1.3
        private const val METRES_PER_MINUTE = 65.0
        private const val SECONDS_PER_MINUTE = 60

        private const val NO_SUBWAY_DATA = "지하철 데이터가 없습니다"

        fun estimateSeconds(distanceM: Double): Int =
            (distanceM * DETOUR / METRES_PER_MINUTE * SECONDS_PER_MINUTE).roundToInt()
    }
}
