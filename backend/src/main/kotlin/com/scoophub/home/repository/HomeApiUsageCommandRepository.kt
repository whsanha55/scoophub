package com.scoophub.home.repository

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.time.LocalDate

/** 지도 API 일일 호출 수 — 외부 호출 전에 1 올리고, 상한은 서비스가 판단한다 */
@Repository
class HomeApiUsageCommandRepository(private val jdbcClient: JdbcClient) {

    /** 오늘·종류의 호출 수를 원자적으로 1 올리고 바뀐 값을 돌려준다 — 동시에 불러도 정확히 한 번씩 오른다 */
    fun reserve(usageDate: LocalDate, apiKind: String): Int = jdbcClient.sql(
        """
        INSERT INTO home_api_usage (usage_date, api_kind, call_count)
        VALUES (:usageDate, :apiKind, 1)
        ON CONFLICT (usage_date, api_kind) DO UPDATE SET call_count = home_api_usage.call_count + 1
        RETURNING call_count
        """,
    )
        .param("usageDate", usageDate)
        .param("apiKind", apiKind)
        .query(Int::class.java)
        .single()
}
