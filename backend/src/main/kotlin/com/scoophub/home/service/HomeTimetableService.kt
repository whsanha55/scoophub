package com.scoophub.home.service

import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoRouteNotFoundException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.KakaoWalkClient
import com.scoophub.home.repository.HomeApiUsageCommandRepository
import com.scoophub.home.repository.HomeCandidateRepository
import com.scoophub.home.repository.HomeDestinationRepository
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_TRANSIT
import com.scoophub.home.repository.HomeNoteRepository
import com.scoophub.home.vo.HomeAccess
import com.scoophub.home.vo.HomeAccessMethod
import com.scoophub.home.vo.HomeAlternativeTime
import com.scoophub.home.vo.HomeCellTime
import com.scoophub.home.vo.HomeDestinationAccess
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomeNearStation
import com.scoophub.home.vo.HomePinAccess
import com.scoophub.home.vo.HomeSubwayRide
import com.scoophub.home.vo.HomeTimetable
import com.scoophub.home.vo.minutesOf
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import kotlin.math.roundToInt

private val log = KotlinLogging.logger {}

/**
 * 핀(후보지) × 목적지 시간표 (#381 v1.1, #383).
 *
 * 칸 = 핀 접근 + 승강장 + 역→역 + 승강장 + 목적지 접근. 접근은 점마다 가장 가까운 역(직선거리)까지 카카오를 한 번만 부른다 —
 * 역이 [WALK_LIMIT_M] 안이면 도보, 더 멀면 대중교통. 그래서 호출은 핀 수 + 목적지 수다. 실패·쿼터 소진이면 직선 공식으로 추정한다.
 * 카카오 응답은 저장하지 않는다(요청에서 쓰고 버린다). 트랜잭션은 걸지 않는다 — 읽기와 외부 호출뿐이다
 */
@Service
class HomeTimetableService(
    private val noteRepository: HomeNoteRepository,
    private val destinationRepository: HomeDestinationRepository,
    private val candidateRepository: HomeCandidateRepository,
    private val usageCommandRepository: HomeApiUsageCommandRepository,
    private val graphLoader: HomeSubwayGraphLoader,
    private val walkClient: KakaoWalkClient,
    private val transitClient: KakaoTransitClient,
    private val clock: Clock,
) {
    fun compute(noteId: Long): HomeTimetable {
        if (!noteRepository.existsById(noteId)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, NOTE_NOT_FOUND)
        }
        val graph = graphLoader.graph()
        if (graph.isEmpty()) {
            throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, NO_SUBWAY_DATA)
        }
        val kakao = KakaoCalls()
        val pins = candidateRepository.findByNoteIdOrderById(noteId).map { candidate ->
            val near = graph.nearestStations(candidate.lat, candidate.lng, 1 + ALTERNATIVE_COUNT)
            HomePinAccess(
                candidateId = requireNotNull(candidate.id),
                access = measureAccess(kakao, candidate.lat, candidate.lng, near.first(), toStation = true),
                alternatives = near.drop(1),
            )
        }
        val enabledDestinations = destinationRepository.findByNoteIdOrderById(noteId).filter { it.enabled }
        val destinations = enabledDestinations.map { destination ->
            val near = graph.nearestStations(destination.lat, destination.lng, 1).first()
            HomeDestinationAccess(
                destinationId = requireNotNull(destination.id),
                access = measureAccess(kakao, destination.lat, destination.lng, near, toStation = false),
            )
        }

        val ridesByStation = mutableMapOf<Long, Map<Long, HomeSubwayRide>>()
        fun ride(from: Long, to: Long): HomeSubwayRide? = ridesByStation.getOrPut(from) { graph.ridesFrom(from) }[to]

        val cells = pins.flatMap { pin ->
            destinations.map { destination ->
                val end = destination.access
                val main = ride(pin.access.station.station.id, end.station.station.id)
                val seconds = main?.let { total(pin.access.seconds, it, end.seconds) }
                HomeCellTime(
                    candidateId = pin.candidateId,
                    destinationId = destination.destinationId,
                    seconds = seconds,
                    ride = main,
                    estimated = pin.access.method == HomeAccessMethod.ESTIMATE ||
                        end.method == HomeAccessMethod.ESTIMATE,
                    alternatives = pin.alternatives.mapNotNull { alt ->
                        ride(alt.station.id, end.station.station.id)?.let {
                            val altSeconds = total(estimateSeconds(alt.distanceM), it, end.seconds)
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
    private fun total(startSeconds: Int, ride: HomeSubwayRide, endSeconds: Int): Int {
        val platform = if (ride.seconds == 0) 0 else PLATFORM_SECONDS * 2
        return startSeconds + platform + ride.seconds + endSeconds
    }

    /** 요청 하나의 카카오 상태 — 카카오가 막히면(429·5xx·timeout) 남은 점은 부르지 않는다. 점마다 순서대로 부르므로 timeout 이 쌓이지 않게 한다 */
    private class KakaoCalls {
        var down = false
    }

    /**
     * 점 ↔ 역 접근 시간. [toStation] 이면 점 → 역(핀), 아니면 역 → 점(목적지) 방향으로 잰다.
     * 카카오 실패·경로 없음·일일 상한이면 직선 공식으로 추정한다
     */
    private fun measureAccess(
        kakao: KakaoCalls,
        lat: Double,
        lng: Double,
        near: HomeNearStation,
        toStation: Boolean,
    ): HomeAccess {
        val walk = near.distanceM <= WALK_LIMIT_M
        val kind = if (walk) API_KIND_WALK else MODE_TRANSIT
        val station = near.station
        val (startLat, startLng, endLat, endLng) =
            if (toStation) listOf(lat, lng, station.lat, station.lng) else listOf(station.lat, station.lng, lat, lng)
        val seconds = if (kakao.down || !reserve(kind)) {
            null
        } else {
            try {
                if (walk) {
                    walkClient.walkSeconds(startLng, startLat, endLng, endLat)
                } else {
                    transitClient.route(startLng, startLat, endLng, endLat, null, null).minutes * SECONDS_PER_MINUTE
                }
            } catch (e: KakaoApiException) {
                // 로그에는 종류·상태 코드만 — 좌표는 남기지 않는다
                log.warn { "home access measure failed. kind=$kind, status=${e.statusCode}" }
                val status = e.statusCode
                if (status == null || status == HTTP_TOO_MANY_REQUESTS || status >= HTTP_SERVER_ERROR) kakao.down = true
                null
            } catch (e: KakaoRouteNotFoundException) {
                null
            }
        }
        return when {
            seconds == null -> HomeAccess(near, estimateSeconds(near.distanceM), HomeAccessMethod.ESTIMATE)
            walk -> HomeAccess(near, seconds, HomeAccessMethod.WALK)
            else -> HomeAccess(near, seconds, HomeAccessMethod.TRANSIT)
        }
    }

    private fun reserve(kind: String): Boolean =
        usageCommandRepository.reserve(HomeKst.today(clock), kind, HomeLegMeasureService.dailyCallCap(kind)) != null

    companion object {
        /** 카카오 도보 길찾기의 일일 사용량 종류 — 대중교통·자차와 따로 센다 */
        const val API_KIND_WALK = "WALK"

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
        private const val HTTP_TOO_MANY_REQUESTS = 429
        private const val HTTP_SERVER_ERROR = 500

        private const val NOTE_NOT_FOUND = "노트를 찾을 수 없습니다"
        private const val NO_SUBWAY_DATA = "지하철 데이터가 없습니다"

        fun estimateSeconds(distanceM: Double): Int =
            (distanceM * DETOUR / METRES_PER_MINUTE * SECONDS_PER_MINUTE).roundToInt()
    }
}
