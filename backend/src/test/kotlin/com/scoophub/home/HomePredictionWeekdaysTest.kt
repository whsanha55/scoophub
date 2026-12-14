package com.scoophub.home

import com.scoophub.home.service.HomeHolidayCalendar
import com.scoophub.home.service.HomeLegMeasureService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.core.io.DefaultResourceLoader
import java.time.LocalDate

/** 자차 예측 대상 평일 고르기 — 카카오내비가 출발 시각을 7일 뒤까지만 받으므로 그 안에서 최대 5일. 공휴일은 실제 목록(holidays.yml)으로 본다 */
class HomePredictionWeekdaysTest {
    private val holidays = HomeHolidayCalendar(DefaultResourceLoader())

    private fun weekdays(today: LocalDate): List<LocalDate> =
        HomeLegMeasureService.nextWeekdays(today, holidays::isHoliday)

    @Test
    fun `금요일에 돌리면 다음 주 월~금 5일이 모두 7일 안에 들어간다`() {
        // 1/9(토)·1/10(일) 은 건너뛰고 1/11~1/15 이 각각 3~7일 뒤다
        assertThat(weekdays(LocalDate.of(2027, 1, 8))).containsExactly(
            LocalDate.of(2027, 1, 11),
            LocalDate.of(2027, 1, 12),
            LocalDate.of(2027, 1, 13),
            LocalDate.of(2027, 1, 14),
            LocalDate.of(2027, 1, 15),
        )
    }

    @Test
    fun `월요일에 돌리면 화~금과 7일째인 다음 주 월요일까지 본다`() {
        // 12/15(1일 뒤)~12/18 과 12/21(7일 뒤). 7일 안에는 늘 평일이 5일 있어 공휴일이 없으면 5일이다
        assertThat(weekdays(LocalDate.of(2026, 12, 14))).hasSize(5)
        assertThat(weekdays(LocalDate.of(2026, 12, 14)).last()).isEqualTo(LocalDate.of(2026, 12, 21))
    }

    @Test
    fun `평일이 공휴일인 날은 빼고 7일 밖은 보지 않는다`() {
        // 12/23(수): 12/25(금, 기독탄신일)을 빼고 12/24·12/28~12/30 의 4일. 12/31 은 8일 뒤다
        assertThat(weekdays(LocalDate.of(2026, 12, 23))).containsExactly(
            LocalDate.of(2026, 12, 24),
            LocalDate.of(2026, 12, 28),
            LocalDate.of(2026, 12, 29),
            LocalDate.of(2026, 12, 30),
        )
    }

    @Test
    fun `7일째 되는 날은 넣고 8일째부터는 보지 않는다`() {
        // 12/15(월): 12/21(다음 주 월, 7일 뒤)까지 보고 12/22(8일 뒤)는 보지 않는다 → 화·수·목·금·월
        assertThat(weekdays(LocalDate.of(2026, 12, 14))).containsExactly(
            LocalDate.of(2026, 12, 15),
            LocalDate.of(2026, 12, 16),
            LocalDate.of(2026, 12, 17),
            LocalDate.of(2026, 12, 18),
            LocalDate.of(2026, 12, 21),
        )
    }

    @Test
    fun `연휴가 끼면 5일이 안 되고 대체공휴일 다음 날까지 7일 안에 없으면 그만둔다`() {
        // 9/23(수): 9/24·25(추석 연휴)·주말을 건너뛰고 9/28~9/30 의 3일. 10/5(대체공휴일)는 어차피 7일 밖이다
        assertThat(weekdays(LocalDate.of(2026, 9, 23))).containsExactly(
            LocalDate.of(2026, 9, 28),
            LocalDate.of(2026, 9, 29),
            LocalDate.of(2026, 9, 30),
        )
    }

    @Test
    fun `7일 안에 평일이 하나도 없으면 빈 목록이다`() {
        assertThat(HomeLegMeasureService.nextWeekdays(LocalDate.of(2026, 12, 15)) { true }).isEmpty()
    }
}
