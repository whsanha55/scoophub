package com.scoophub.suto

import com.scoophub.suto.dto.SutoItemResponse
import com.scoophub.suto.dto.SutoMarkResponse
import com.scoophub.suto.service.SutoViews
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.entry
import org.junit.jupiter.api.Test
import tools.jackson.databind.json.JsonMapper
import java.time.Instant
import java.time.LocalDate

/** 보드별 요약 숫자. 화면에 있던 규칙을 옮긴 것이라 경계값을 확인한다 */
class SutoViewsTest {

    private val json = JsonMapper.builder().build()
    private val friday = LocalDate.parse("2026-12-18")
    private val saturday = LocalDate.parse("2026-12-19")

    private fun item(
        extKey: String = "k",
        id: Long = 1,
        category: String? = null,
        area: String? = null,
        start: String? = null,
        end: String? = null,
        data: String = "{}",
        mark: String? = null,
    ) = SutoItemResponse(
        id = id,
        extKey = extKey,
        isManual = false,
        title = extKey,
        url = null,
        category = category,
        area = area,
        startDate = start?.let(LocalDate::parse),
        endDate = end?.let(LocalDate::parse),
        firstSeenAt = Instant.EPOCH,
        data = json.readTree(data),
        mark = mark?.let { SutoMarkResponse(it, "", null, null, Instant.EPOCH, null, json.readTree("{}")) },
    )

    private fun stats(board: String, items: List<SutoItemResponse>, today: LocalDate = friday) =
        SutoViews.statsOf(board, items, owner = true, today).associate { it.label to it.value }

    @Test
    fun `장부 폰 대기는 오너 할 일이 아니고 전체 보기와 상태 칩에 나온다`() {
        // given
        val items = listOf("넘김", "보류", "폰 대기").map { item(data = """{"status": "$it"}""") }

        // when
        val ledgerViews = SutoViews.viewsOf("suto", owner = true, friday)
        val views = SutoViews.countViews(ledgerViews, items).associate { it.key to it.count }
        val statuses = SutoViews.ledgerStatuses(items).associate { it.key to it.count }

        // then
        assertThat(views).contains(entry("todo", 2), entry("all", 3)).doesNotContainKey("etc")
        assertThat(statuses).contains(entry("폰 대기", 1))
    }

    @Test
    fun `장부 미발표 보기는 봇 판정 없이 발표일이 지난 응모완료도 넣고, 발표일이 없으면 마감 14일 뒤로 본다`() {
        // given: 오늘은 2026-12-18
        val items = listOf(
            item(id = 1, data = """{"status": "확인 필요"}"""),
            item(id = 2, data = """{"status": "확인 필요", "win": {"state": "의심"}}"""),
            item(id = 3, data = """{"status": "응모완료", "result": "2026-12-17"}"""),
            item(id = 4, data = """{"status": "응모완료", "result": "2026-12-17", "win": {"state": ""}}"""),
            item(id = 5, data = """{"status": "응모완료", "result": "2026-12-18"}"""),
            item(id = 6, data = """{"status": "응모완료", "result": "2026-12-10", "win": {"state": "DM 발표"}}"""),
            item(id = 7, data = """{"status": "응모완료", "end": "2026-12-03"}"""),
            item(id = 8, data = """{"status": "응모완료", "end": "2026-12-04"}"""),
            item(id = 9, data = """{"status": "응모완료", "end": "2026-11-01", "result": "2026-12-20"}"""),
            item(id = 10, data = """{"status": "응모완료"}"""),
            item(id = 11, data = """{"status": "낙첨", "result": "2026-12-10"}"""),
        )

        // when
        val unseen = SutoViews.viewsOf("suto", owner = true, friday).first { it.key == "unseen" }

        // then
        assertThat(items.filter(unseen.matches).map { it.id }).containsExactly(1L, 3L, 4L, 7L)
    }

    @Test
    fun `장부 당첨 대기 보기는 봇 판정이 없거나 DM 발표인 응모완료만 넣는다`() {
        // given
        val items = listOf(
            item(id = 1, data = """{"status": "응모완료"}"""),
            item(id = 2, data = """{"status": "응모완료", "win": {"state": ""}}"""),
            item(id = 3, data = """{"status": "응모완료", "win": {"state": "DM 발표"}}"""),
            item(id = 4, data = """{"status": "응모완료", "win": {"state": "당첨 확인 요청"}}"""),
            item(id = 5, data = """{"status": "확인 필요", "win": {"state": "당첨 확인 요청"}}"""),
            item(id = 6, data = """{"status": "낙첨"}"""),
        )

        // when
        val wait = SutoViews.viewsOf("suto", owner = true, friday).first { it.key == "wait" }

        // then
        assertThat(items.filter(wait.matches).map { it.id }).containsExactly(1L, 2L, 3L)
    }

    @Test
    fun `장부 검색은 항목 번호를 숫자·#숫자·복사한 글로 찾고 상태가 없는 행도 나온다`() {
        // given
        val items = listOf(
            item(id = 757801, data = """{"status": "낙첨"}"""),
            item(id = 757802, data = """{"status": "낙첨"}"""),
            item(id = 757803),
        )
        val search = { q: String -> items.filter { SutoViews.isLedgerFound(it, q) }.map { it.id } }

        // when / then
        listOf("757801", "#757801", " #757801 ", "[suto #757801]", "[suto #757801] 커피 이벤트").forEach {
            assertThat(search(it)).describedAs(it).containsExactly(757801L)
        }
        assertThat(search("#757803")).containsExactly(757803L)
    }

    @Test
    fun `장부 검색은 번호 일부로는 찾지 않고 글자 검색은 그대로 한다`() {
        // given
        val items = listOf(
            item(id = 757801, extKey = "커피 이벤트", data = """{"status": "넘김"}"""),
            item(id = 2, data = """{"status": "낙첨", "prize": "상품권 7578원"}"""),
            item(id = 3, data = """{"status": "후보", "host": "Coffee 757801"}"""),
            item(id = 4, extKey = "커피 상태 없음"),
        )
        val search = { q: String -> items.filter { SutoViews.isLedgerFound(it, q) }.map { it.id } }

        // when / then
        assertThat(search("7578")).containsExactly(2L, 3L)
        assertThat(search("#7578")).isEmpty()
        assertThat(search("7578011")).isEmpty()
        assertThat(search("757801")).containsExactly(757801L, 3L)
        assertThat(search("커피")).containsExactly(757801L)
        assertThat(search("coffee")).containsExactly(3L)
    }

    @Test
    fun `데이트 7일 안 신청 마감은 오늘부터 6일 뒤까지, 패스는 뺀다`() {
        // given
        val items = listOf(
            item(data = """{"applyEnd": "2026-12-18"}"""),
            item(data = """{"applyEnd": "2026-12-24"}"""),
            item(data = """{"applyEnd": "2026-12-25"}"""),
            item(data = """{"applyEnd": "2026-12-20"}""", mark = "패스"),
        )

        // when / then
        assertThat(stats("date", items)["7일 안 신청 마감"]).isEqualTo("2")
    }

    @Test
    fun `데이트 무료 행사는 지난 것을 빼고, 신청한 건은 신청 마감이 지나도 센다`() {
        // given
        val items = listOf(
            item(data = """{"free": true}"""),
            item(data = """{"free": true, "applyEnd": "2026-12-17"}"""),
            item(data = """{"free": true, "applyEnd": "2026-12-17"}""", mark = "신청함"),
            item(data = """{"free": true, "visitEnd": "2026-12-17"}""", mark = "신청함"),
        )

        // when / then
        assertThat(stats("date", items)["무료 행사"]).isEqualTo("2")
    }

    @Test
    fun `데이트 보기 건수는 지난 것·패스를 뺀 수도 세고, 패스 보기는 그대로 센다`() {
        // given
        val items = listOf(
            item(),
            item(data = """{"applyEnd": "2026-12-17"}"""),
            item(data = """{"applyEnd": "2026-12-17"}""", mark = "관심"),
            item(data = """{"applyEnd": "2026-12-17"}""", mark = "신청함"),
            item(mark = "패스"),
        )

        // when
        val views = SutoViews.countViews(SutoViews.viewsOf("date", owner = true, friday), items) {
            SutoViews.isGone("date", it, friday)
        }.associate { it.key to (it.count to it.liveCount) }

        // then
        assertThat(views).containsEntry("unmarked", 2 to 1)
            .containsEntry("관심", 1 to 0)
            .containsEntry("신청함", 1 to 1)
            .containsEntry("패스", 1 to 1)
            .containsEntry("all", 5 to 2)
    }

    @Test
    fun `2호선 오늘 저녁은 평일이면 평일 저녁, 주말이면 주말에 여는 곳이고 하 등급과 패스는 뺀다`() {
        // given
        val items = listOf(
            item(data = """{"wkEve": true}"""),
            item(data = """{"wkend": true}"""),
            item(data = """{"wkEve": true, "wkend": true, "lv": "하"}"""),
            item(data = """{"wkEve": true, "wkend": true}""", mark = "패스"),
            item(start = "2026-12-20", data = """{"wkEve": true, "wkend": true}"""),
        )

        // when / then
        assertThat(stats("line2", items, friday)["오늘 저녁 가능"]).isEqualTo("1")
        assertThat(stats("line2", items, saturday)["오늘 저녁 가능"]).isEqualTo("1")
    }

    @Test
    fun `2호선 7일 안 종료는 끝나는 날이 7일 안이고 가볼래는 표시한 것을 센다`() {
        // given
        val items = listOf(
            item(end = "2026-12-25"),
            item(end = "2026-12-26"),
            item(),
            item(mark = "가볼래"),
        )

        // when
        val line2 = stats("line2", items)

        // then
        assertThat(line2["7일 안 종료"]).isEqualTo("1")
        assertThat(line2["가볼래"]).isEqualTo("1")
    }

    @Test
    fun `여행은 가격과 출발일이 있는 출발만 상품으로 묶고 최저 1인을 만원 단위로 보인다`() {
        // given
        val items = listOf(
            item("a|2027-01-02", start = "2027-01-02", data = """{"price1": 315000}"""),
            item("a|2027-01-09", start = "2027-01-09", data = """{"price1": 400000}"""),
            item("b|2027-01-02", start = "2027-01-02", data = """{"price1": 1200000}"""),
            item("manual"),
        )

        // when / then
        assertThat(stats("travel", items)).containsExactly(
            entry("상품", "2"),
            entry("출발일", "3"),
            entry("최저 1인", "31.5만"),
        )
    }

    @Test
    fun `청약 무순위 접수 예정은 수도권만, 알림 대상은 오너 조회에만 있다`() {
        // given
        val items = listOf(
            item(category = "apt", area = "서울"),
            item(category = "apt", area = "부산"),
            item(category = "sale", data = """{"ok": true}"""),
        )

        // when
        val owner = stats("housing", items)
        val public = SutoViews.statsOf("housing", items, owner = false, friday).map { it.label }

        // then
        assertThat(owner).containsEntry("수도권 무순위 접수 예정", "1").containsEntry("일반분양 알림 대상", "1")
        assertThat(public).containsExactly("수도권 무순위 접수 예정")
    }

    @Test
    fun `청약 기타 칩은 분류 없는 항목이 있을 때만 보인다`() {
        // given
        val views = SutoViews.viewsOf("housing", owner = false, friday)

        // when
        val without = SutoViews.countViews(views, listOf(item(category = "apt"))).map { it.key }
        val with = SutoViews.countViews(views, listOf(item(category = "apt"), item())).map { it.key }

        // then
        assertThat(without).containsExactly("apt", "sale", "pub")
        assertThat(with).containsExactly("apt", "sale", "pub", "etc")
    }
}
