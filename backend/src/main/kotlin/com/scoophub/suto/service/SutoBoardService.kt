package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoBoardItemsResponse
import com.scoophub.suto.dto.SutoBoardResponse
import com.scoophub.suto.dto.SutoErrorResponse
import com.scoophub.suto.dto.SutoHistoryResponse
import com.scoophub.suto.dto.SutoItemResponse
import com.scoophub.suto.dto.SutoOwnerBoardResponse
import com.scoophub.suto.repository.SutoQueryRepository
import com.scoophub.suto.vo.SutoBoardRow
import com.scoophub.suto.vo.TravelBase
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId

/** 보드 조회. 공개 조회는 공개·켜진 보드의 공개 뷰와 공개 설정만, 오너 조회는 전부(표시 포함) */
@Service
class SutoBoardService(
    private val repository: SutoQueryRepository,
    private val json: JsonMapper,
    private val clock: Clock,
) {

    fun findPublicBoards(): List<SutoBoardResponse> = repository.findPublicBoards().map(SutoBoardResponse::from)

    fun findAllBoards(): List<SutoOwnerBoardResponse> = repository.findAllBoards().map(SutoOwnerBoardResponse::from)

    fun getBoardItems(board: String, month: YearMonth?, owner: Boolean): SutoBoardItemsResponse {
        val row = getBoard(board, owner)
        // 기준가는 공개 여부와 상관없이 거르는 데 쓰고, 응답에는 공개 조회면 공개 설정만 내린다
        val allSettings = repository.findSettings(board, publicOnly = false)
        val base = if (board == TRAVEL) {
            allSettings.firstOrNull { it.key == TRAVEL_BASE_KEY }?.let { travelBaseOf(json.readTree(it.value)) }
        } else {
            null
        }
        val settings = allSettings.filter { owner || it.isPublic }.associate { it.key to json.readTree(it.value) }
        val today = LocalDate.now(clock.withZone(SEOUL))
        val items = repository.findItems(board, today, month, base, owner).map { SutoItemResponse.from(it, json) }
        return SutoBoardItemsResponse(
            board = row.board,
            title = row.title,
            updatedAt = row.updatedAt,
            settings = settings,
            items = if (board == TRAVEL) pickTravel(items) else items,
        )
    }

    fun findErrors(board: String): List<SutoErrorResponse> {
        getBoard(board, owner = true)
        return repository.findErrorsSinceLastRun(board, ERROR_LIMIT).map(SutoErrorResponse::from)
    }

    /** 오너 전용: 보이는 항목의 변경 이력(최신부터). 없는·숨긴 항목은 404 */
    fun findHistory(id: Long): List<SutoHistoryResponse> {
        repository.findItem(id) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "항목을 찾을 수 없습니다")
        return repository.findHistory(id).map { SutoHistoryResponse.from(it, json) }
    }

    /** 공개 조회에서 비공개·숨긴 보드는 없는 보드와 같게 404 */
    fun getBoard(board: String, owner: Boolean): SutoBoardRow = repository.findBoard(board)
        ?.takeIf { owner || (it.isPublic && !it.hidden) }
        ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "보드를 찾을 수 없습니다")

    /**
     * 상품(ext_key 의 마지막 '|' 앞)마다 5번째로 싼 가격 이하 출발 전부(동점 포함).
     * 출발일이나 숫자 1인가가 없는 항목(웹에서 직접 넣은 항목 등)은 고를 수 없어 그대로 둔다.
     */
    private fun pickTravel(items: List<SutoItemResponse>): List<SutoItemResponse> {
        val (priced, unpriced) = items.partition { it.startDate != null && it.data.path(PRICE1).isNumber }
        return pickPriced(priced) + unpriced
    }

    private fun pickPriced(items: List<SutoItemResponse>): List<SutoItemResponse> = items
        .groupBy { it.extKey.substringBeforeLast('|') }
        .values
        .flatMap { deps ->
            TravelPick.cheapest(
                deps,
                TravelPick.PER_PRODUCT,
                dep = { requireNotNull(it.startDate) },
                price = { it.data.path(PRICE1).asLong() },
            )
        }

    private fun travelBaseOf(value: JsonNode): TravelBase? {
        val flight = value.path("flight")
        val room = value.path("room")
        return if (flight.isNumber && room.isNumber) TravelBase(flight.asLong(), room.asLong()) else null
    }

    companion object {
        const val TRAVEL = "travel"
        private const val TRAVEL_BASE_KEY = "base"
        private const val PRICE1 = "price1"
        private const val ERROR_LIMIT = 100
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
