package com.scoophub.suto

import com.scoophub.suto.service.TravelPick
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.LocalDate

/** 상품당 싼 5개 = 5번째로 싼 가격 이하 전부(RANK() <= 5). 가격이 같으면 5개보다 많이 보인다 */
class TravelPickTest {

    private fun pick(vararg deps: Pair<String, Int>): List<String> =
        TravelPick.cheapest(deps.toList(), TravelPick.PER_PRODUCT, {
            LocalDate.parse(it.first)
        }, { it.second.toLong() })
            .map { it.first }

    @Test
    fun `가격이 모두 다르면 가장 싼 5개를 출발일 순으로 고른다`() {
        val picked = pick(
            "2027-01-09" to 310000,
            "2027-01-02" to 300000,
            "2027-01-30" to 360000,
            "2027-01-16" to 320000,
            "2027-01-23" to 340000,
            "2027-01-05" to 330000,
        )

        assertThat(picked).containsExactly("2027-01-02", "2027-01-05", "2027-01-09", "2027-01-16", "2027-01-23")
    }

    @Test
    fun `5번째 가격에 동점이 여럿이면 그 가격의 출발을 모두 고른다`() {
        val picked = pick(
            "2027-01-01" to 290000,
            "2027-01-02" to 300000,
            "2027-01-03" to 310000,
            "2027-01-04" to 320000,
            "2027-01-05" to 330000,
            "2027-01-06" to 330000,
            "2027-01-07" to 330000,
            "2027-01-08" to 340000,
        )

        assertThat(picked).hasSize(7).doesNotContain("2027-01-08")
    }

    @Test
    fun `앞 순위 동점이 5개를 넘으면 그 동점만 고르고 다음 가격은 뺀다`() {
        // RANK: 299000 여섯 개가 모두 1위, 319000 은 7위
        val picked = pick(
            "2027-01-01" to 299000,
            "2027-01-08" to 299000,
            "2027-01-15" to 299000,
            "2027-01-22" to 299000,
            "2027-01-29" to 299000,
            "2027-02-05" to 299000,
            "2027-01-03" to 319000,
        )

        assertThat(picked).hasSize(6).doesNotContain("2027-01-03")
    }

    @Test
    fun `출발이 5개 이하면 모두 고른다`() {
        assertThat(pick("2027-01-09" to 400000, "2027-01-02" to 300000)).containsExactly("2027-01-02", "2027-01-09")
    }
}
