package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoBoardItemsResponse
import com.scoophub.suto.dto.SutoBoardResponse
import com.scoophub.suto.dto.SutoBoardSummaryResponse
import com.scoophub.suto.dto.SutoErrorResponse
import com.scoophub.suto.dto.SutoHistoryResponse
import com.scoophub.suto.dto.SutoItemResponse
import com.scoophub.suto.dto.SutoOwnerBoardResponse
import com.scoophub.suto.repository.SutoQueryRepository
import com.scoophub.suto.vo.SutoBoardRow
import com.scoophub.suto.vo.SutoItemQuery
import com.scoophub.suto.vo.TravelBase
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import tools.jackson.databind.node.ObjectNode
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

    /**
     * 고른 보기의 항목. view 가 없으면 기본 보기(첫째).
     * 응모 장부는 q(전체 검색)가 status(상태 칩)보다, status 가 view 보다 먼저다.
     */
    fun getBoardItems(board: String, month: YearMonth?, owner: Boolean, query: SutoItemQuery): SutoBoardItemsResponse {
        val loaded = loadBoard(board, month, owner)
        val q = query.q?.takeIf { board == SutoViews.LEDGER && it.isNotBlank() }
        val statuses = query.statuses.takeIf { board == SutoViews.LEDGER && it.isNotEmpty() }
        val view = if (q == null && statuses == null) getView(board, owner, query.view) else null
        val items = loaded.items.filter { item ->
            when {
                q != null -> SutoViews.isLedgerFound(item, q)
                statuses != null -> SutoViews.hasLedgerStatus(item, statuses)
                else -> requireNotNull(view).matches(item)
            }
        }
        return SutoBoardItemsResponse(
            board = loaded.board.board,
            title = loaded.board.title,
            updatedAt = loaded.board.updatedAt,
            settings = loaded.settings,
            view = view?.key,
            items = if (board == SutoViews.LEDGER) items.map(::withLedSync) else items,
        )
    }

    fun getSummary(board: String, month: YearMonth?, owner: Boolean): SutoBoardSummaryResponse {
        val items = loadBoard(board, month, owner).items
        val today = today()
        return SutoBoardSummaryResponse(
            views = SutoViews.countViews(SutoViews.viewsOf(board, owner, today), items) {
                SutoViews.isGone(board, it, today)
            },
            statuses = if (board == SutoViews.LEDGER) SutoViews.ledgerStatuses(items) else emptyList(),
            stats = SutoViews.statsOf(board, items, owner, today),
        )
    }

    private fun loadBoard(board: String, month: YearMonth?, owner: Boolean): LoadedBoard {
        val row = getBoard(board, owner)
        // 기준가는 공개 여부와 상관없이 거르는 데 쓰고, 응답에는 공개 조회면 공개 설정만 내린다
        val allSettings = repository.findSettings(board, publicOnly = false)
        val base = if (board == TRAVEL) {
            allSettings.firstOrNull { it.key == TRAVEL_BASE_KEY }?.let { travelBaseOf(json.readTree(it.value)) }
        } else {
            null
        }
        val settings = allSettings.filter { owner || it.isPublic }.associate { it.key to json.readTree(it.value) }
        val today = today()
        val items = repository.findItems(board, today, month, base, owner).map { SutoItemResponse.from(it, json) }
        val shown = when (board) {
            TRAVEL -> pickTravel(items)
            SutoViews.LEDGER -> items.filter { SutoViews.isLedgerVisible(it, today) }
            else -> items
        }
        return LoadedBoard(row, settings, shown)
    }

    private fun getView(board: String, owner: Boolean, key: String?): SutoView {
        val views = SutoViews.viewsOf(board, owner, today())
        return if (key == null) {
            views.first()
        } else {
            views.firstOrNull { it.key == key }
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "없는 보기입니다: $key")
        }
    }

    // data.led 는 봇의 장부 원본이라 화면이 쓰는 led.sync 만 내린다(docs/suto-contract.md)
    private fun withLedSync(item: SutoItemResponse): SutoItemResponse {
        val data = item.data as? ObjectNode ?: return item
        val led = data.remove(LED) ?: return item
        led.get(LED_SYNC)?.let { data.putObject(LED).replace(LED_SYNC, it) }
        return item
    }

    private fun today(): LocalDate = LocalDate.now(clock.withZone(SEOUL))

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
        private const val LED = "led"
        private const val LED_SYNC = "sync"
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }

    private class LoadedBoard(
        val board: SutoBoardRow,
        val settings: Map<String, JsonNode>,
        val items: List<SutoItemResponse>,
    )
}
