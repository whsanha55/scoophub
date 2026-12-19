package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoItemCreateRequest
import com.scoophub.suto.dto.SutoItemPatchRequest
import com.scoophub.suto.dto.SutoItemResponse
import com.scoophub.suto.dto.SutoMarkRequest
import com.scoophub.suto.dto.SutoMarkResponse
import com.scoophub.suto.dto.SutoSettingRequest
import com.scoophub.suto.dto.SutoSettingResponse
import com.scoophub.suto.dto.SutoVerdictRequest
import com.scoophub.suto.repository.SutoQueryRepository
import com.scoophub.suto.vo.SutoItemCreate
import com.scoophub.suto.vo.SutoItemPatch
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** 오너 쓰기: 항목·표시·설정. 바뀐 값은 트리거가 suto_item_history·suto_setting_history 에 남긴다 */
@Service
class SutoOwnerService(
    private val repository: SutoQueryRepository,
    private val boardService: SutoBoardService,
    private val json: JsonMapper,
    private val clock: Clock,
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

    /**
     * 응모 장부 오너 판정(응모한 건만): data.owner = {win, why, due, at(KST)} 와 화면 상태를 바로 바꾼다.
     * 자동화(run.py ledger)는 owner 를 덮지 않고 at 이 새로우면 슈투 응모함 칸을 맞춘다. 미정은 봇 판정(win)을 지워 당첨 확인이 다시 보게.
     */
    @Transactional
    fun changeVerdict(id: Long, request: SutoVerdictRequest): SutoItemResponse {
        val item = repository.findItem(id) ?: throw itemNotFound()
        if (item.board != LEDGER) throw badRequest("판정은 응모 장부에서만 할 수 있습니다")
        if (json.readTree(item.data).path("status").asText("") !in DONE) throw badRequest("응모한 건만 판정할 수 있습니다")
        val status = VERDICTS[request.win] ?: throw badRequest("판정은 ${VERDICTS.keys.joinToString(", ")} 중 하나여야 합니다")
        val owner = mapOf(
            "win" to request.win,
            "why" to request.why.orEmpty().trim(),
            "due" to request.due.orEmpty().trim(),
            "at" to KST_AT.format(clock.instant()),
        )
        repository.setVerdict(id, json.writeValueAsString(mapOf("owner" to owner, "status" to status)), request.win == "미정")
        return getItem(id)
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

        /** 응모한 건의 상태(발표 결과와 상관없이) — 판정 대상 */
        private val DONE = setOf("응모완료", "확인 필요", "당첨", "낙첨", "확인 불가")

        /** 오너 판정 → 화면 상태. 미정은 봇 판정을 지우므로 응모완료(다음 동기화가 슈투 응모함 기준으로 다시 계산) */
        private val VERDICTS = mapOf("당첨" to "당첨", "낙첨" to "낙첨", "미정" to "응모완료")

        /** run.py 와 같은 모양(YYYY-MM-DD HH:MM:SS) — 반영 여부(led.sync)를 이 문자열로 비교한다 */
        private val KST_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Seoul"))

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
