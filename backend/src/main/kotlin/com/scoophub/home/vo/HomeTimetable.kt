package com.scoophub.home.vo

/** 초를 분으로 반올림한다 */
fun minutesOf(seconds: Int): Int = (seconds + 30) / 60

/** 시간표에 넣은 점(핀·목적지) 하나 — 이름과 좌표. 서버에 저장하지 않는다 */
data class HomePoint(val name: String, val lat: Double, val lng: Double)

/** 접근 구간을 잰 방법 — 카카오 도보·카카오 대중교통(역에서 먼 점)·직선 공식 추정(실패·쿼터 소진) */
enum class HomeAccessMethod { WALK, TRANSIT, ESTIMATE }

/** 점(핀·목적지) ↔ 역 */
data class HomeAccess(val station: HomeNearStation, val seconds: Int, val method: HomeAccessMethod)

/**
 * 점 한 곳과 후보 역(가까운 순, #390). 첫 번째는 가장 가까운 역으로 카카오로 재고, 나머지는 걸어갈 만한 거리 안의 역으로
 * 직선 공식으로 추정한다. 칸마다 양 끝 후보 중 가장 빠른 조합을 쓴다
 */
data class HomePointAccess(val point: HomePoint, val candidates: List<HomeAccess>)

/**
 * 시간표 한 칸 — 고른 양 끝 역의 접근([start]·[end])과 그 사이 경로. 지하철로 이어지지 않으면 [seconds]·[ride] 가 null 이고
 * 양 끝은 가장 가까운 역이다. [estimated] 는 고른 양 끝 접근 중 하나라도 공식 추정이거나, 같은 역이라 점 ↔ 점 직선 추정을 썼거나,
 * 경로가 기본값 환승 구간([HomeSubwayRide.fallbackTransfer])을 지났으면 true
 */
data class HomeCellTime(
    val seconds: Int?,
    val ride: HomeSubwayRide?,
    val estimated: Boolean,
    val start: HomeAccess,
    val end: HomeAccess,
)

/** [cells] 는 [핀][목적지] — 요청에 넣은 순서 그대로다 */
data class HomeTimetable(
    val pins: List<HomePointAccess>,
    val destinations: List<HomePointAccess>,
    val cells: List<List<HomeCellTime>>,
)
