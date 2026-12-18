package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoItemCreateRequest
import com.scoophub.suto.dto.SutoItemPatchRequest
import com.scoophub.suto.dto.SutoItemResponse
import com.scoophub.suto.dto.SutoMarkRequest
import com.scoophub.suto.dto.SutoMarkResponse
import com.scoophub.suto.dto.SutoSettingRequest
import com.scoophub.suto.dto.SutoSettingResponse
import com.scoophub.suto.repository.SutoQueryRepository
import com.scoophub.suto.vo.SutoItemCreate
import com.scoophub.suto.vo.SutoItemPatch
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper

/** 오너 쓰기: 항목·표시·설정. 바뀐 값은 트리거가 suto_item_history·suto_setting_history 에 남긴다 */
@Service
class SutoOwnerService(
    private val repository: SutoQueryRepository,
    private val boardService: SutoBoardService,
    private val json: JsonMapper,
) {

    @Transactional
    fun createItem(board: String, request: SutoItemCreateRequest): SutoItemResponse {
        boardService.getBoard(board, owner = true)
        if (request.extKey.isBlank()) throw badRequest("키(ext_key)를 입력하세요")
        val item = SutoItemCreate(
            extKey = request.extKey,
            title = request.title,
            url = request.url,
            category = request.category,
            area = request.area,
            startDate = request.startDate,
            endDate = request.endDate,
            data = objectJson(request.data) ?: "{}",
        )
        val id = repository.insertItem(board, item)
            ?: throw ResponseStatusException(HttpStatus.CONFLICT, "이미 있는 키(ext_key)입니다")
        return getItem(id)
    }

    @Transactional
    fun updateItem(id: Long, request: SutoItemPatchRequest): SutoItemResponse {
        val patch = SutoItemPatch(
            title = request.title,
            url = request.url,
            category = request.category,
            area = request.area,
            startDate = request.startDate,
            endDate = request.endDate,
            dataPatch = objectJson(request.data),
        )
        if (repository.updateItem(id, patch) == 0) throw itemNotFound()
        return getItem(id)
    }

    @Transactional
    fun removeItem(id: Long) {
        if (repository.removeItem(id) == 0) throw itemNotFound()
    }

    /** 응모 장부에서 did | skip | bot 을 고르면 자동화가 처리할 요청(req_state = 대기)이 된다 */
    @Transactional
    fun changeMark(id: Long, request: SutoMarkRequest): SutoMarkResponse {
        val item = repository.findItem(id) ?: throw itemNotFound()
        val allowed = STATUSES[item.board].orEmpty()
        if (request.status != null && request.status !in allowed) {
            throw badRequest("상태는 ${allowed.joinToString(", ")} 중 하나여야 합니다")
        }
        val reqState = if (item.board == LEDGER && request.status != null) REQ_PENDING else null
        repository.upsertMark(id, request.status, request.memo, reqState, objectJson(request.data))
        return SutoMarkResponse.from(requireNotNull(getItemRow(id).mark), json)
    }

    @Transactional
    fun changeSetting(board: String, key: String, request: SutoSettingRequest): SutoSettingResponse {
        boardService.getBoard(board, owner = true)
        val row = repository.upsertSetting(
            board,
            key,
            json.writeValueAsString(request.value),
            request.isPublic,
            request.keepHistory,
        )
        return SutoSettingResponse.from(row, json)
    }

    private fun getItem(id: Long) = SutoItemResponse.from(getItemRow(id), json)

    private fun getItemRow(id: Long) = repository.findItem(id) ?: throw itemNotFound()

    /** suto_item.data·suto_item_mark.data 는 JSON 객체만(CHECK). null 은 바꾸지 않음 */
    private fun objectJson(node: JsonNode?): String? {
        if (node == null || node.isNull) return null
        if (!node.isObject) throw badRequest("data 는 JSON 객체여야 합니다")
        return json.writeValueAsString(node)
    }

    private fun itemNotFound() = ResponseStatusException(HttpStatus.NOT_FOUND, "항목을 찾을 수 없습니다")

    private fun badRequest(detail: String) = ResponseStatusException(HttpStatus.BAD_REQUEST, detail)

    companion object {
        private const val LEDGER = "suto"
        private const val REQ_PENDING = "대기"

        /** 보드마다 상태값이 달라 DB CHECK 대신 여기서 검증한다. 청약 달력은 상태 없이 메모만 */
        private val STATUSES = mapOf(
            "housing" to emptySet(),
            "line2" to setOf("가볼래", "다녀옴", "패스"),
            "date" to setOf("관심", "봇 신청", "신청함", "확정", "다녀옴", "패스"),
            "travel" to setOf("관심", "예약함", "패스"),
            LEDGER to setOf("did", "skip", "bot"),
        )
    }
}
