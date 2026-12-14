package com.scoophub.home.repository

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.time.LocalDate

/** 지도 API 일일 호출 수 — 외부 호출 전에 원자적으로 예약하고, 상한을 넘으면 거절한다 */
@Repository
class HomeApiUsageCommandRepository(private val jdbcClient: JdbcClient) {

    /**
     * 오늘·종류의 호출 수를 1 올리고 바뀐 값을 돌려준다 — 이미 [cap] 에 닿았으면 올리지 않고 null (거절).
     * 조건까지 한 문장으로 처리해 동시에 불러도 상한을 넘기지 않는다: INSERT 는 첫 호출에서만 들어가고(1),
     * 그 뒤는 UPDATE 의 WHERE 가 call_count < cap 일 때만 참이라 거절된 호출은 세지 않는다
     */
    fun reserve(usageDate: LocalDate, apiKind: String, cap: Int): Int? = jdbcClient.sql(
        """
        INSERT INTO home_api_usage (usage_date, api_kind, call_count)
        VALUES (:usageDate, :apiKind, 1)
        ON CONFLICT (usage_date, api_kind) DO UPDATE SET call_count = home_api_usage.call_count + 1
        WHERE home_api_usage.call_count < :cap
        RETURNING call_count
        """,
    )
        .param("usageDate", usageDate)
        .param("apiKind", apiKind)
        .param("cap", cap)
        .query(Int::class.java)
        .optional()
        .orElse(null)
}
