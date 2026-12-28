package com.scoophub.suto

import com.scoophub.TestcontainersConfiguration
import com.scoophub.global.auth.JwtService
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.contains
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
class SutoPhoneApiTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
) {
    private val fixtures = SutoTestFixtures(jdbcClient)
    private val superBearer by lazy { "Bearer ${jwtService.create("admin@test.com", true)}" }
    private val userBearer by lazy { "Bearer ${jwtService.create("user@test.com", false)}" }

    @BeforeEach
    fun setUp() = fixtures.clean()

    @Test
    fun `폰 알림은 오너만 본다`() {
        mockMvc.get(URL).andExpect { status { isUnauthorized() } }
        mockMvc.get(URL) { header("Authorization", userBearer) }.andExpect { status { isForbidden() } }
        mockMvc.get(URL) { header("Authorization", superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(0) }
        }
    }

    @Test
    fun `받은 시각 최신부터 주고 상태와 검색어로 거른다`() {
        // given: 늦게 넣었지만 먼저 받은 알림(id 순서와 받은 순서가 다름)
        fixtures.savePhoneNotice("a", "문자", "당첨 100% 안내", "2026-12-28T10:00:00+09:00", "보냄")
        fixtures.savePhoneNotice("b", "인스타", "Liked your photo", "2026-12-28T09:00:00+09:00", "안 보냄")

        // when / then
        owner("").andExpect { jsonPath("$.data[*].app") { value(contains("문자", "인스타")) } }
        owner("?state=안 보냄").andExpect { jsonPath("$.data[*].app") { value(contains("인스타")) } }
        owner("?q=liked").andExpect { jsonPath("$.data[*].app") { value(contains("인스타")) } }
        owner("?q=100%").andExpect { jsonPath("$.data.length()") { value(1) } }
        owner("?state=없음").andExpect { status { isBadRequest() } }
    }

    @Test
    fun `50건씩 이어 받으면 같은 시각이어도 빠지거나 겹치지 않는다`() {
        // given
        val ids = (1..60).map { fixtures.savePhoneNotice("k$it", "카톡", "글 $it", "2026-12-28T10:00:00+09:00") }

        // when
        val first = idsOf("")
        val second = idsOf("?before=${first.last()}")

        // then
        assertThat(first).hasSize(50)
        assertThat(first + second).containsExactlyElementsOf(ids.reversed())
    }

    @Test
    fun `자동화 롤은 넣고 고칠 수만 있고 지울 수 없다`() {
        val can = { privilege: String ->
            jdbcClient.sql("SELECT has_table_privilege('suto_writer', 'suto_phone_notice', :p)")
                .param("p", privilege).query(Boolean::class.java).single()
        }
        assertThat(listOf("SELECT", "INSERT", "UPDATE").all(can)).isTrue()
        assertThat(can("DELETE")).isFalse()
    }

    private fun owner(query: String) = mockMvc.get(URL + query) { header("Authorization", superBearer) }

    private fun idsOf(query: String): List<Long> {
        val body = owner(query).andReturn().response.contentAsString
        return Regex(""""id":(\d+)""").findAll(body).map { it.groupValues[1].toLong() }.toList()
    }

    companion object {
        private const val URL = "/api/suto/owner/phone-notices"
    }
}
