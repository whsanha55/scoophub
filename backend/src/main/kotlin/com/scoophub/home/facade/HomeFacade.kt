package com.scoophub.home.facade

import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoRouteNotFoundException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.KakaoWalkClient
import com.scoophub.home.dto.HomePlaceResponse
import com.scoophub.home.enums.HomeApiKindEnum
import com.scoophub.home.service.HomeTimetableService
import com.scoophub.home.service.HomeTimetableService.Companion.CANDIDATE_COUNT
import com.scoophub.home.service.HomeTimetableService.Companion.WALK_LIMIT_M
import com.scoophub.home.vo.HomeAccess
import com.scoophub.home.vo.HomeAccessMethod
import com.scoophub.home.vo.HomeNearStation
import com.scoophub.home.vo.HomePoint
import com.scoophub.home.vo.HomePointAccess
import com.scoophub.home.vo.HomeTimetable
import com.scoophub.home.vo.HomeTransitEstimate
import com.scoophub.home.vo.minutesOf
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.web.server.ResponseStatusException
import java.time.Clock

private val log = KotlinLogging.logger {}

/**
 * 사는곳 비교에서 카카오를 부르는 작업 — 장소 검색, 시간표의 접근 구간 측정, 지하철로 이어지지 않는 칸의 대중교통 추정
 * (spring.md 2절: 외부 API 호출은 Facade).
 *
 * 접근 구간은 점마다 가장 가까운 역(직선거리)까지 카카오를 한 번만 부른다 — 역이 [WALK_LIMIT_M] 안이면 도보, 더 멀면 대중교통.
 * 그래서 호출은 핀 수 + 목적지 수 이하다. 실패·쿼터 소진이면 직선 공식으로 추정한다.
 * [WALK_LIMIT_M] 안의 다른 역도 후보로 넣되 직선 공식으로만 추정한다(#390) — 가장 가까운 역이 가장 빠른 역은 아니다.
 * 카카오 응답은 저장하지 않는다(요청에서 쓰고 버린다, #367 6.2절)
 */
@Component
class HomeFacade(
    private val localClient: KakaoLocalClient,
    private val walkClient: KakaoWalkClient,
    private val transitClient: KakaoTransitClient,
    private val timetableService: HomeTimetableService,
    private val clock: Clock,
) {
    /** 장소 검색 — 2자 미만은 400, 카카오 실패는 502. 검색어는 앞뒤 공백을 덜고 카카오에 넘긴다 */
    fun searchPlaces(query: String): List<HomePlaceResponse> {
        val keyword = query.trim()
        if (keyword.length < MIN_QUERY_LENGTH) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, SHORT_QUERY_MESSAGE)
        }
        val places = try {
            localClient.searchPlaces(keyword)
        } catch (e: KakaoApiException) {
            // 예외 메시지 대신 타입만 — 요청 주소에 검색어가 들어 있다
            log.warn { "home place search failed. reason=${e.javaClass.simpleName}, status=${e.statusCode}" }
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, PLACE_SEARCH_FAILED_MESSAGE)
        }
        return places.map { HomePlaceResponse.from(it) }
    }

    /** 핀 × 목적지 시간표. 지하철 데이터가 없으면 503 (카카오를 부르기 전에 확인한다) */
    fun timetable(pins: List<HomePoint>, destinations: List<HomePoint>): HomeTimetable {
        val graph = timetableService.graph()
        val kakao = KakaoCalls()
        fun access(point: HomePoint, toStation: Boolean): HomePointAccess {
            val near = graph.nearestStations(point.lat, point.lng, CANDIDATE_COUNT)
            val others = near.drop(1).filter { it.distanceM <= WALK_LIMIT_M }.map {
                HomeAccess(it, HomeTimetableService.estimateSeconds(it.distanceM), HomeAccessMethod.ESTIMATE)
            }
            return HomePointAccess(point, listOf(measureAccess(kakao, point, near.first(), toStation)) + others)
        }
        val pinAccesses = pins.map { access(it, toStation = true) }
        val destinationAccesses = destinations.map { access(it, toStation = false) }
        return timetableService.timetable(graph, pinAccesses, destinationAccesses)
    }

    /**
     * 지하철로 이어지지 않는 칸의 대중교통 추정 — 핀 → 목적지를 카카오 대중교통(버스 포함)으로 딱 한 번 잰다. 화면이 요청할 때만 부른다.
     * 시간표와 달리 실패를 추정값으로 바꾸지 않는다 — 이 값 하나만 보려고 누른 것이므로 그대로 알린다.
     * 일일 상한이면 429 (카카오를 부르지 않는다), 카카오 실패는 502, 경로 없음은 빈 값이다.
     * 카카오가 429 로 답한 것(카카오 쪽 무료 쿼터 소진)도 429 다 — 오늘은 더 못 잰다는 같은 사정이고, 장애(502)로 보이면
     * 사용자는 다시 시도만 하게 된다
     */
    fun estimate(pin: HomePoint, destination: HomePoint): HomeTransitEstimate {
        val queriedAt = clock.instant()
        if (!timetableService.reserve(HomeApiKindEnum.TRANSIT)) {
            throw ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, TRANSIT_QUOTA_MESSAGE)
        }
        return try {
            val route = transitClient.fastestRoute(pin.lng, pin.lat, destination.lng, destination.lat)
            HomeTransitEstimate(minutesOf(route.seconds), route.transitSections, queriedAt)
        } catch (e: KakaoRouteNotFoundException) {
            HomeTransitEstimate(null, null, queriedAt)
        } catch (e: KakaoApiException) {
            // 로그에는 상태 코드만 — 예외 메시지·좌표는 남기지 않는다
            log.warn { "home transit estimate failed. status=${e.statusCode}" }
            if (e.statusCode == HTTP_TOO_MANY_REQUESTS) {
                throw ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, TRANSIT_QUOTA_MESSAGE)
            }
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, TRANSIT_FAILED_MESSAGE)
        }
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
        point: HomePoint,
        near: HomeNearStation,
        toStation: Boolean,
    ): HomeAccess {
        val walk = near.distanceM <= WALK_LIMIT_M
        val kind = if (walk) HomeApiKindEnum.WALK else HomeApiKindEnum.TRANSIT
        val station = near.station
        val (startLat, startLng, endLat, endLng) = if (toStation) {
            listOf(point.lat, point.lng, station.lat, station.lng)
        } else {
            listOf(station.lat, station.lng, point.lat, point.lng)
        }
        val seconds = if (kakao.down || !timetableService.reserve(kind)) {
            null
        } else {
            try {
                if (walk) {
                    walkClient.walkSeconds(startLng, startLat, endLng, endLat)
                } else {
                    transitClient.minutes(startLng, startLat, endLng, endLat) * SECONDS_PER_MINUTE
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
            seconds == null ->
                HomeAccess(near, HomeTimetableService.estimateSeconds(near.distanceM), HomeAccessMethod.ESTIMATE)

            walk -> HomeAccess(near, seconds, HomeAccessMethod.WALK)

            else -> HomeAccess(near, seconds, HomeAccessMethod.TRANSIT)
        }
    }

    companion object {
        private const val MIN_QUERY_LENGTH = 2
        private const val SHORT_QUERY_MESSAGE = "검색어는 2자 이상 입력해주세요"
        private const val PLACE_SEARCH_FAILED_MESSAGE = "장소 검색에 실패했습니다"

        private const val SECONDS_PER_MINUTE = 60
        private const val HTTP_TOO_MANY_REQUESTS = 429
        private const val HTTP_SERVER_ERROR = 500

        private const val TRANSIT_FAILED_MESSAGE = "대중교통 경로 조회에 실패했습니다"
        private val TRANSIT_QUOTA_MESSAGE =
            "오늘 대중교통 경로 조회 한도(${HomeApiKindEnum.TRANSIT.dailyCap}건)를 다 썼습니다. 내일 다시 시도해주세요."
    }
}
