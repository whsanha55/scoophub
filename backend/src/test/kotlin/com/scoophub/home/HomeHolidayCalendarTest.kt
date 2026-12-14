package com.scoophub.home

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.scoophub.home.service.HomeHolidayCalendar
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.core.io.DefaultResourceLoader
import java.time.LocalDate

/** 공휴일 목록(home/holidays.yml) — 날짜는 한국천문연구원 달력자료·우주항공청 월력요항과 맞춘다 */
class HomeHolidayCalendarTest {
    private val calendar = HomeHolidayCalendar(DefaultResourceLoader())

    private fun date(text: String): LocalDate = LocalDate.parse(text)

    @Test
    fun `2026년 설날·추석 연휴와 대체공휴일을 안다`() {
        // given / when / then — 설날 2/16~18, 추석 9/24~26, 삼일절(일)·부처님오신날(일)·광복절(토)·개천절(토)의 대체공휴일
        assertThat(calendar.coveredYears()).containsExactly(2026, 2027, 2028)
        val holidays2026 = listOf(
            "2026-01-01",
            "2026-02-16", "2026-02-17", "2026-02-18",
            "2026-03-01", "2026-03-02",
            "2026-05-01", "2026-05-05",
            "2026-05-24", "2026-05-25",
            "2026-06-03", "2026-06-06",
            "2026-07-17",
            "2026-08-15", "2026-08-17",
            "2026-09-24", "2026-09-25", "2026-09-26",
            "2026-10-03", "2026-10-05",
            "2026-10-09",
            "2026-12-25",
        )
        holidays2026.forEach { assertThat(calendar.isHoliday(date(it))).`as`(it).isTrue() }
    }

    @Test
    fun `2027년 설날·추석 연휴과 대체공휴일 7일을 안다`() {
        // 설날 2/6~8 + 대체 2/9, 노동절 대체 5/3, 추석 9/14~16, 제헌절 대체 7/19, 광복절 대체 8/16, 개천절 대체 10/4, 한글날 대체 10/11, 기독탄신일 대체 12/27
        val holidays2027 = listOf(
            "2027-01-01",
            "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09",
            "2027-03-01",
            "2027-05-01", "2027-05-03", "2027-05-05", "2027-05-13",
            "2027-06-06",
            "2027-07-17", "2027-07-19",
            "2027-08-15", "2027-08-16",
            "2027-09-14", "2027-09-15", "2027-09-16",
            "2027-10-03", "2027-10-04",
            "2027-10-09", "2027-10-11",
            "2027-12-25", "2027-12-27",
        )
        holidays2027.forEach { assertThat(calendar.isHoliday(date(it))).`as`(it).isTrue() }
    }

    @Test
    fun `2028년 설날·추석 연휴과 개천절 겹침 대체공휴일·선거일을 안다`() {
        // 설날 1/26~28, 국회의원선거일 4/12, 추석 10/2~4(개천절 10/3 겹침) + 대체 10/5
        val holidays2028 = listOf(
            "2028-01-01",
            "2028-01-26", "2028-01-27", "2028-01-28",
            "2028-03-01",
            "2028-04-12",
            "2028-05-01", "2028-05-02", "2028-05-05",
            "2028-06-06",
            "2028-07-17",
            "2028-08-15",
            "2028-10-02", "2028-10-03", "2028-10-04", "2028-10-05",
            "2028-10-09",
            "2028-12-25",
        )
        holidays2028.forEach { assertThat(calendar.isHoliday(date(it))).`as`(it).isTrue() }
    }

    @Test
    fun `평일과 주말은 공휴일이 아니다 — 주말은 잡이 따로 건너뛴다`() {
        assertThat(calendar.isHoliday(date("2026-12-15"))).isFalse()
        assertThat(calendar.isHoliday(date("2026-12-12"))).isFalse()
        assertThat(calendar.isHoliday(date("2026-12-13"))).isFalse()
        // 대체공휴일이 없는 날 — 현충일(토) 다음 월요일
        assertThat(calendar.isHoliday(date("2026-06-08"))).isFalse()
        // 목록에 없는 연도
        assertThat(calendar.isHoliday(date("2029-01-01"))).isFalse()
    }

    @Test
    fun `목록에 없는 연도를 물으면 연도마다 한 번 경고를 남긴다`() {
        // given — 로거는 파일 단위로 선언되어 이름이 클래스와 다르므로 루트 로거에서 받는다
        val logger = LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME) as Logger
        val appender = ListAppender<ILoggingEvent>()
        appender.start()
        logger.addAppender(appender)

        // when
        try {
            calendar.isHoliday(date("2029-03-01"))
            calendar.isHoliday(date("2029-05-05"))
            calendar.isHoliday(date("2026-03-01"))
        } finally {
            logger.detachAppender(appender)
        }

        // then — 갱신을 놓치면 공휴일을 재게 되므로 알려 준다 (같은 해는 한 번만)
        val warnings = appender.list.filter { it.message.contains("2029") }
        assertThat(warnings).hasSize(1)
        assertThat(warnings[0].level).isEqualTo(Level.WARN)
        assertThat(warnings[0].formattedMessage).contains("2029")
    }
}
