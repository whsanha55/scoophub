package com.scoophub.suto.service

import java.time.LocalDate

/**
 * 여행 상품 하나의 출발 중 싼 n개. 가격이 같으면 모두 보인다:
 * n번째로 싼 가격 이하인 출발 전부(SQL 의 RANK() OVER (ORDER BY price1) <= n 과 같다). 결과는 출발일 순.
 */
object TravelPick {
    const val PER_PRODUCT = 5

    fun <T> cheapest(deps: List<T>, n: Int, dep: (T) -> LocalDate, price: (T) -> Long): List<T> {
        val cutoff = deps.map(price).sorted().getOrNull(n - 1) ?: return deps.sortedBy(dep)
        return deps.filter { price(it) <= cutoff }.sortedBy(dep)
    }
}
