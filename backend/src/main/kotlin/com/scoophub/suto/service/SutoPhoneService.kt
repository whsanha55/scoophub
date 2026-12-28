package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoPhoneNoticeResponse
import com.scoophub.suto.repository.SutoPhoneQueryRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

/** 서브폰 알림 기록 조회(오너 전용) */
@Service
class SutoPhoneService(private val repository: SutoPhoneQueryRepository) {

    @Transactional(readOnly = true)
    fun findNotices(state: String?, q: String?, beforeId: Long?): List<SutoPhoneNoticeResponse> {
        if (state != null && state !in STATES) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "상태는 ${STATES.joinToString(", ")} 중 하나여야 합니다")
        }
        return repository.findNotices(state, q?.trim()?.ifEmpty { null }, beforeId, PAGE)
            .map(SutoPhoneNoticeResponse::from)
    }

    companion object {
        /** 한 번에 주는 건수. 화면은 이보다 적게 오면 끝으로 본다(use-phone-notices.ts PAGE) */
        const val PAGE = 50
        private val STATES = listOf("대기", "보냄", "안 보냄")
    }
}
