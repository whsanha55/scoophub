package com.scoophub.home

import com.scoophub.global.api.ApiResponse
import com.scoophub.global.api.ResponseMeta
import com.scoophub.global.auth.SuperOnly
import com.scoophub.home.dto.HomeEstimateRequest
import com.scoophub.home.dto.HomeEstimateResponse
import com.scoophub.home.dto.HomePlaceResponse
import com.scoophub.home.dto.HomeTimetableRequest
import com.scoophub.home.dto.HomeTimetableResponse
import com.scoophub.home.facade.HomeFacade
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import jakarta.validation.Valid
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.Clock

/**
 * 사는곳 비교 API — 상태를 갖지 않는다(#385). 핀·목적지는 요청 본문으로 받고 저장하지 않는다.
 * 사용자는 super 한 명이라 [SuperOnly] 로 막는다. 카카오 호출은 모두 [HomeFacade] 를 거친다.
 * 좌표는 대한민국 범위(33~39, 124~133)만 받는다 — 시간표·추정 모두 [com.scoophub.home.dto.HomePointRequest] 로 검증한다
 */
@RestController
@RequestMapping("/api/home")
class HomeController(private val facade: HomeFacade, private val clock: Clock) {
    @Tag(name = "Home")
    @Operation(summary = "장소 검색 후보 (이름·주소·좌표) — 고른 결과를 핀·목적지 좌표로 쓴다")
    @SuperOnly
    @GetMapping("/places")
    fun searchPlaces(@RequestParam query: String): ApiResponse<List<HomePlaceResponse>> {
        val places = facade.searchPlaces(query)
        return ApiResponse.ok(places, ResponseMeta(clock.instant(), total = places.size))
    }

    @Tag(name = "Home")
    @Operation(
        summary = "시간표 — 핀 × 목적지의 지하철 기준 시간. 점마다 가장 가까운 역까지 카카오를 한 번 부른다(저장하지 않는다)",
    )
    @SuperOnly
    @PostMapping("/timetable")
    fun timetable(@Valid @RequestBody request: HomeTimetableRequest): ApiResponse<HomeTimetableResponse> {
        val timetable = facade.timetable(request.toPins(), request.toDestinations())
        return ApiResponse.ok(HomeTimetableResponse.from(timetable), ResponseMeta(clock.instant()))
    }

    @Tag(name = "Home")
    @Operation(
        summary = "대중교통 추정 — 지하철로 이어지지 않는 칸 하나를 버스 포함 카카오 대중교통으로 잰다. " +
            "화면이 요청할 때만 카카오를 1건 부르고 저장하지 않는다",
    )
    @SuperOnly
    @PostMapping("/timetable/estimate")
    fun estimate(@Valid @RequestBody request: HomeEstimateRequest): ApiResponse<HomeEstimateResponse> {
        val estimate = facade.estimate(request.toPin(), request.toDestination())
        return ApiResponse.ok(HomeEstimateResponse.from(estimate), ResponseMeta(clock.instant()))
    }
}
