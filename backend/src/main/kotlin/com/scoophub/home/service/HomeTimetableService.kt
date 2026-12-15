package com.scoophub.home.service

import com.scoophub.home.enums.HomeApiKindEnum
import com.scoophub.home.repository.HomeApiUsageCommandRepository
import com.scoophub.home.vo.HomeAccessMethod
import com.scoophub.home.vo.HomeAlternativeTime
import com.scoophub.home.vo.HomeCellTime
import com.scoophub.home.vo.HomeDestinationAccess
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomePinAccess
import com.scoophub.home.vo.HomeSubwayRide
import com.scoophub.home.vo.HomeTimetable
import com.scoophub.home.vo.minutesOf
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
        pins: List<HomePinAccess>,
        destinations: List<HomeDestinationAccess>,
    ): HomeTimetable {
        val ridesByStation = mutableMapOf<Long, Map<Long, HomeSubwayRide>>()
        fun ride(from: Long, to: Long): HomeSubwayRide? = ridesByStation.getOrPut(from) { graph.ridesFrom(from) }[to]

        val cells = pins.map { pin ->
            destinations.map { destination ->
                val from = pin.access.station.station.id
                val to = destination.access.station.station.id
                val end = destination.access.seconds
                val main = ride(from, to)
                var seconds = main?.let { total(from, to, pin.access.seconds, it, end) }
                var estimated = pin.access.method == HomeAccessMethod.ESTIMATE ||
                    destination.access.method == HomeAccessMethod.ESTIMATE
                if (from == to) {
                    // 같은 역이면 역을 거쳐 걷는 것보다 점 ↔ 점으로 바로 가는 게 짧을 수 있다
                    val direct = estimateSeconds(
                        HomeSubwayGraph.distanceM(
                            pin.point.lat,
                            pin.point.lng,
                            destination.point.lat,
                            destination.point.lng,
                        ),
                    )
                    if (seconds == null || direct < seconds) {
                        seconds = direct
                        estimated = true
                    }
                }
                HomeCellTime(
                    seconds = seconds,
                    ride = main,
                    estimated = estimated,
                    alternatives = pin.alternatives.mapNotNull { alt ->
                        ride(alt.station.id, to)?.let {
                            val altSeconds = total(alt.station.id, to, estimateSeconds(alt.distanceM), it, end)
                            // 화면에 보이는 분으로 비교한다 — 30분 vs 30분을 "더 빠름"으로 내지 않는다
                            val faster = seconds == null || minutesOf(altSeconds) < minutesOf(seconds)
                            HomeAlternativeTime(alt.station.id, altSeconds, faster)
                        }
                    },
                )
            }
        }
        return HomeTimetable(pins, destinations, cells)
    }

    /** 승강장 상수는 지하철을 탈 때만 더한다 — 양 끝이 같은 역이면 역을 지나 걷기만 한다 */
    private fun total(from: Long, to: Long, startSeconds: Int, ride: HomeSubwayRide, endSeconds: Int): Int {
        val platform = if (from == to) 0 else PLATFORM_SECONDS * 2
        return startSeconds + platform + ride.seconds + endSeconds
    }

    companion object {
        /** 이 거리 안의 역은 걸어서, 더 먼 역은 대중교통으로 잰다 (#381) */
        const val WALK_LIMIT_M = 1_200.0

        /** 핀 쪽 참고용 역 수 — 두 번째부터 네 번째로 가까운 역 */
        const val ALTERNATIVE_COUNT = 3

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
