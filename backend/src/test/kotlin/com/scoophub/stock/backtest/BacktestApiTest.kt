package com.scoophub.stock.backtest

import com.scoophub.TestcontainersConfiguration
import com.scoophub.global.auth.JwtService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.json.JsonMapper

/** 백테스트 API 배선 — 전략 목록, 실행(super) → 저장 → 목록·상세. 관심종목이 비어 있어도 기록은 남는다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
class BacktestApiTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jsonMapper: JsonMapper,
) {
    private val superBearer by lazy { "Bearer ${jwtService.create("admin@test.com", true)}" }
    private val memberBearer by lazy { "Bearer ${jwtService.create("member@test.com", false)}" }

    private fun run(bearer: String, body: String) = mockMvc.post("/api/stock/backtest/runs") {
        header("Authorization", bearer)
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    @Test
    fun `전략 목록은 7종 - 가족·기본값·격자 포함`() {
        mockMvc.get("/api/stock/backtest/strategies").andExpect {
            status { isOk() }
            jsonPath("$.data.length()") { value(7) }
            jsonPath("$.data[0].id") { value("golden_cross") }
            jsonPath("$.data[0].family") { value("trend") }
            jsonPath("$.data[0].defaults.fast") { value(50.0) }
            jsonPath("$.data[0].grid.fast.length()") { value(2) }
            jsonPath("$.data[6].id") { value("momentum_rank") }
            jsonPath("$.data[6].cross_sectional") { value(true) }
        }
    }

    @Test
    fun `실행은 super 만, 잘못된 전략은 400, 결과는 저장되어 목록·상세로 돌아온다`() {
        run(memberBearer, """{"strategy_id":"golden_cross","mode":"full"}""").andExpect { status { isForbidden() } }
        run(superBearer, """{"strategy_id":"nope","mode":"full"}""").andExpect { status { isBadRequest() } }

        val res =
            run(superBearer, """{"strategy_id":"golden_cross","mode":"full","params":{"fast":20}}""")
                .andExpect {
                    status { isOk() }
                    jsonPath("$.data.strategy_id") { value("golden_cross") }
                    jsonPath("$.data.params.fast") { value(20.0) }
                    jsonPath("$.data.params.slow") { value(200.0) }
                    jsonPath("$.data.metrics.full") { exists() }
                    jsonPath("$.data.metrics.benchmark") { exists() }
                    jsonPath("$.data.equity") { isArray() }
                }.andReturn().response
        val id = jsonMapper.readTree(res.contentAsString).at("/data/id").asLong()
        assertThat(id).isPositive()

        mockMvc.get("/api/stock/backtest/runs").andExpect {
            status { isOk() }
            jsonPath("$.data[0].strategy_id") { value("golden_cross") }
            jsonPath("$.data[0].equity") { isArray() }
        }
        mockMvc.get("/api/stock/backtest/runs/$id").andExpect {
            status { isOk() }
            jsonPath("$.data.id") { value(id) }
        }
        mockMvc.get("/api/stock/backtest/runs/999999").andExpect { status { isNotFound() } }

        // walk-forward(기본 모드) — OOS 지표·벤치마크 곡선·창 정보. 목록은 최신순
        run(superBearer, """{"strategy_id":"ma_price"}""").andExpect {
            status { isOk() }
            jsonPath("$.data.mode") { value("walk_forward") }
            jsonPath("$.data.metrics.oos") { exists() }
            jsonPath("$.data.metrics.benchmark_oos") { exists() }
            jsonPath("$.data.detail.benchmark_equity") { isArray() }
            jsonPath("$.data.detail.windows") { isArray() }
            jsonPath("$.data.detail.pick_counts") { exists() }
        }
        mockMvc.get("/api/stock/backtest/runs").andExpect {
            jsonPath("$.data[0].strategy_id") { value("ma_price") }
            jsonPath("$.data[1].strategy_id") { value("golden_cross") }
        }
    }
}
