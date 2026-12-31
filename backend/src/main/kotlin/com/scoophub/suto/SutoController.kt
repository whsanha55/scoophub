package com.scoophub.suto

import com.scoophub.global.api.ApiResponse
import com.scoophub.global.api.ResponseMeta
import com.scoophub.global.auth.SuperOnly
import com.scoophub.suto.dto.SutoActionEventsResponse
import com.scoophub.suto.dto.SutoActionResponse
import com.scoophub.suto.dto.SutoActionSummaryResponse
import com.scoophub.suto.dto.SutoBoardItemsResponse
import com.scoophub.suto.dto.SutoBoardResponse
import com.scoophub.suto.dto.SutoBoardSummaryResponse
import com.scoophub.suto.dto.SutoErrorResponse
import com.scoophub.suto.dto.SutoHistoryResponse
import com.scoophub.suto.dto.SutoItemCreateRequest
import com.scoophub.suto.dto.SutoItemPatchRequest
import com.scoophub.suto.dto.SutoItemResponse
import com.scoophub.suto.dto.SutoMarkRequest
import com.scoophub.suto.dto.SutoMarkResponse
import com.scoophub.suto.dto.SutoOwnerBoardResponse
import com.scoophub.suto.dto.SutoPhoneNoticeResponse
import com.scoophub.suto.dto.SutoSettingRequest
import com.scoophub.suto.dto.SutoSettingResponse
import com.scoophub.suto.dto.SutoVerdictRequest
import com.scoophub.suto.service.SutoActionService
import com.scoophub.suto.service.SutoBoardService
import com.scoophub.suto.service.SutoOwnerService
import com.scoophub.suto.service.SutoPhoneService
import com.scoophub.suto.vo.SutoActionQuery
import com.scoophub.suto.vo.SutoItemQuery
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.Clock
import java.time.LocalDate
import java.time.YearMonth

/**
 * suto-event 보드. 공개 API 는 로그인 없이 공개 보드만(suto_item_public),
 * 오너 API(/api/suto/owner/…) 는 응모 장부·표시·설정·오류까지.
 */
@Tag(name = "Suto")
@RestController
class SutoController(
    private val boardService: SutoBoardService,
    private val ownerService: SutoOwnerService,
    private val phoneService: SutoPhoneService,
    private val actionService: SutoActionService,
    private val clock: Clock,
) {

    @Operation(summary = "공개 보드 목록(바로가기)")
    @GetMapping("/api/suto/boards")
    fun getBoards(): ApiResponse<List<SutoBoardResponse>> {
        val boards = boardService.findPublicBoards()
        return ApiResponse.ok(boards, ResponseMeta(clock.instant(), total = boards.size))
    }

    @Operation(
        summary = "공개 보드 항목 (view 는 summary 의 보기, 없으면 기본 보기. month=YYYY-MM 은 시작일의 달, " +
            "여행은 기준가 안에서 상품당 5번째로 싼 가격 이하 출발 전부)",
    )
    @GetMapping("/api/suto/boards/{board}/items")
    fun getBoardItems(
        @PathVariable board: String,
        @RequestParam(required = false) month: YearMonth?,
        @RequestParam(required = false) view: String?,
    ): ApiResponse<SutoBoardItemsResponse> =
        itemsResponse(boardService.getBoardItems(board, month, owner = false, SutoItemQuery(view = view)))

    @Operation(summary = "공개 보드 요약 (보기 칩·건수·요약 숫자, month 는 items 와 같음)")
    @GetMapping("/api/suto/boards/{board}/summary")
    fun getBoardSummary(
        @PathVariable board: String,
        @RequestParam(required = false) month: YearMonth?,
    ): ApiResponse<SutoBoardSummaryResponse> =
        ApiResponse.ok(boardService.getSummary(board, month, owner = false), ResponseMeta(clock.instant()))

    @Operation(summary = "오너 보드 목록 (숨김·비공개 보드, 마지막 반영 이후 오류 수 포함)")
    @SuperOnly
    @GetMapping("/api/suto/owner/boards")
    fun getOwnerBoards(): ApiResponse<List<SutoOwnerBoardResponse>> {
        val boards = boardService.findAllBoards()
        return ApiResponse.ok(boards, ResponseMeta(clock.instant(), total = boards.size))
    }

    @Operation(
        summary = "오너 보드 항목 (표시·비공개 설정 포함, 응모 장부도). " +
            "응모 장부는 q(전체 검색, 항목 번호도) > status(상태 칩, 쉼표) > view 순",
    )
    @SuperOnly
    @GetMapping("/api/suto/owner/boards/{board}/items")
    fun getOwnerBoardItems(
        @PathVariable board: String,
        @RequestParam(required = false) month: YearMonth?,
        @RequestParam(required = false) view: String?,
        @RequestParam(required = false) status: List<String>?,
        @RequestParam(required = false) q: String?,
    ): ApiResponse<SutoBoardItemsResponse> {
        val query = SutoItemQuery(view = view, statuses = status.orEmpty(), q = q)
        return itemsResponse(boardService.getBoardItems(board, month, owner = true, query))
    }

    @Operation(summary = "오너 보드 요약 (표시로 나눈 보기, 응모 장부 상태 칩까지)")
    @SuperOnly
    @GetMapping("/api/suto/owner/boards/{board}/summary")
    fun getOwnerBoardSummary(
        @PathVariable board: String,
        @RequestParam(required = false) month: YearMonth?,
    ): ApiResponse<SutoBoardSummaryResponse> =
        ApiResponse.ok(boardService.getSummary(board, month, owner = true), ResponseMeta(clock.instant()))

    @Operation(summary = "항목 추가 (웹에서 넣은 항목은 자동 목록 교체에서 숨기지 않음)")
    @SuperOnly
    @PostMapping("/api/suto/owner/boards/{board}/items")
    fun createItem(
        @PathVariable board: String,
        @RequestBody body: SutoItemCreateRequest,
    ): ApiResponse<SutoItemResponse> =
        ApiResponse.ok(ownerService.createItem(board, body), ResponseMeta(clock.instant()))

    @Operation(summary = "항목 수정 (보낸 컬럼만 바꾸고 data 는 합침)")
    @SuperOnly
    @PatchMapping("/api/suto/owner/items/{id}")
    fun updateItem(@PathVariable id: Long, @RequestBody body: SutoItemPatchRequest): ApiResponse<SutoItemResponse> =
        ApiResponse.ok(ownerService.updateItem(id, body), ResponseMeta(clock.instant()))

    @Operation(summary = "항목 삭제 (숨김: removed_at)")
    @SuperOnly
    @DeleteMapping("/api/suto/owner/items/{id}")
    fun removeItem(@PathVariable id: Long): ApiResponse<Map<String, Long>> {
        ownerService.removeItem(id)
        return ApiResponse.ok(mapOf("deleted" to id), ResponseMeta(clock.instant()))
    }

    @Operation(summary = "항목 변경 이력 (최신부터, 표시 변경은 _mark 안)")
    @SuperOnly
    @GetMapping("/api/suto/owner/items/{id}/history")
    fun getItemHistory(@PathVariable id: Long): ApiResponse<List<SutoHistoryResponse>> {
        val history = boardService.findHistory(id)
        return ApiResponse.ok(history, ResponseMeta(clock.instant(), total = history.size))
    }

    @Operation(summary = "표시 저장 (상태·메모·data 합침)")
    @SuperOnly
    @PutMapping("/api/suto/owner/items/{id}/mark")
    fun changeMark(@PathVariable id: Long, @RequestBody body: SutoMarkRequest): ApiResponse<SutoMarkResponse> =
        ApiResponse.ok(ownerService.changeMark(id, body), ResponseMeta(clock.instant()))

    @Operation(summary = "응모 장부 오너 판정 (당첨·낙첨·미정 — 자동화가 덮지 않고 슈투 응모함을 맞춤)")
    @SuperOnly
    @PutMapping("/api/suto/owner/items/{id}/verdict")
    fun changeVerdict(@PathVariable id: Long, @RequestBody body: SutoVerdictRequest): ApiResponse<SutoItemResponse> =
        ApiResponse.ok(ownerService.changeVerdict(id, body), ResponseMeta(clock.instant()))

    @Operation(summary = "보드 설정 저장 (값 통째로)")
    @SuperOnly
    @PutMapping("/api/suto/owner/boards/{board}/settings/{key}")
    fun changeSetting(
        @PathVariable board: String,
        @PathVariable key: String,
        @RequestBody body: SutoSettingRequest,
    ): ApiResponse<SutoSettingResponse> =
        ApiResponse.ok(ownerService.changeSetting(board, key, body), ResponseMeta(clock.instant()))

    @Operation(summary = "마지막 자동화 반영 이후 오류 (최신 100건)")
    @SuperOnly
    @GetMapping("/api/suto/owner/boards/{board}/errors")
    fun getErrors(@PathVariable board: String): ApiResponse<List<SutoErrorResponse>> {
        val errors = boardService.findErrors(board)
        return ApiResponse.ok(errors, ResponseMeta(clock.instant(), total = errors.size))
    }

    @Operation(summary = "서브폰 알림 기록 (받은 시각 최신부터 50건씩, before = 앞 쪽의 마지막 id, q 는 앱·보낸 사람·방·본문)")
    @SuperOnly
    @GetMapping("/api/suto/owner/phone-notices")
    fun getPhoneNotices(
        @RequestParam(required = false) state: String?,
        @RequestParam(required = false) q: String?,
        @RequestParam(required = false) before: Long?,
    ): ApiResponse<List<SutoPhoneNoticeResponse>> {
        val notices = phoneService.findNotices(state, q, before)
        return ApiResponse.ok(notices, ResponseMeta(clock.instant(), returned = notices.size))
    }

    @Operation(summary = "응모 행동 기록 (행동한 시각 최신부터 50건씩, before = 앞 쪽의 마지막 id, from·to = 한국 날짜, 양 끝 포함)")
    @SuperOnly
    @GetMapping("/api/suto/owner/actions")
    fun getActions(
        @RequestParam(required = false) itemId: Long?,
        @RequestParam(required = false) platform: String?,
        @RequestParam(required = false) action: String?,
        @RequestParam(required = false) result: String?,
        @RequestParam(required = false) from: LocalDate?,
        @RequestParam(required = false) to: LocalDate?,
        @RequestParam(required = false) before: Long?,
    ): ApiResponse<List<SutoActionResponse>> {
        val query = SutoActionQuery(itemId, platform, action, result, beforeId = before)
        val actions = actionService.findActions(query, from, to)
        return ApiResponse.ok(actions, ResponseMeta(clock.instant(), returned = actions.size))
    }

    @Operation(summary = "응모한 이벤트별 행동 기록 (최신부터 응모한 날 3일치씩, before = 앞 쪽의 마지막 날짜, from·to = 한국 날짜, 양 끝 포함)")
    @SuperOnly
    @GetMapping("/api/suto/owner/actions/events")
    fun getActionEvents(
        @RequestParam(required = false) platform: String?,
        @RequestParam(required = false) from: LocalDate?,
        @RequestParam(required = false) to: LocalDate?,
        @RequestParam(required = false) before: LocalDate?,
    ): ApiResponse<SutoActionEventsResponse> {
        val page = actionService.findEvents(platform, from, to, before)
        return ApiResponse.ok(page, ResponseMeta(clock.instant(), returned = page.events.size))
    }

    @Operation(summary = "응모 행동 타입·플랫폼 목록과 기간의 행동 건수 (from·to = 한국 날짜, 양 끝 포함)")
    @SuperOnly
    @GetMapping("/api/suto/owner/actions/summary")
    fun getActionSummary(
        @RequestParam(required = false) from: LocalDate?,
        @RequestParam(required = false) to: LocalDate?,
    ): ApiResponse<SutoActionSummaryResponse> =
        ApiResponse.ok(actionService.findSummary(from, to), ResponseMeta(clock.instant()))

    private fun itemsResponse(body: SutoBoardItemsResponse) =
        ApiResponse.ok(body, ResponseMeta(clock.instant(), total = body.items.size, returned = body.items.size))
}
