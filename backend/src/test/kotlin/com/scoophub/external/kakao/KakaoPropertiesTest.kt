package com.scoophub.external.kakao

import com.scoophub.global.config.ScoophubProperties
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.Test
import org.springframework.boot.context.properties.bind.Binder
import org.springframework.boot.env.YamlPropertySourceLoader
import org.springframework.core.env.SystemEnvironmentPropertySource
import org.springframework.core.io.ClassPathResource
import org.springframework.core.io.FileSystemResource
import org.springframework.core.io.Resource
import org.springframework.mock.env.MockEnvironment
import java.nio.file.Path
import java.time.Duration

/** 환경 변수·설정 파일 → `scoophub.kakao` 바인딩. 스프링 컨텍스트 없이 Binder 로만 검증 */
class KakaoPropertiesTest {
    @Test
    fun `KAKAO_REST_API_KEY 환경 변수가 scoophub kakao rest-api-key 로 연결된다`() {
        // given
        val env = mapOf("KAKAO_REST_API_KEY" to "test-key")

        // when
        val props = bind(env)

        // then
        assertThat(props.kakao.restApiKey).isEqualTo("test-key")
    }

    @Test
    fun `환경 변수가 없으면 키는 비고 운영 기본 주소와 5초 timeout 을 쓴다`() {
        // given
        val env = emptyMap<String, Any>()

        // when
        val props = bind(env)

        // then
        assertThat(props.kakao.restApiKey).isEmpty()
        assertThat(props.kakao.dapiUrl).isEqualTo("https://dapi.kakao.com")
        assertThat(props.kakao.naviUrl).isEqualTo("https://apis-navi.kakaomobility.com")
        assertThat(props.kakao.timeout).isEqualTo(Duration.ofSeconds(5))
    }

    @Test
    fun `주소와 timeout 도 환경 변수로 덮어쓸 수 있다`() {
        // given
        val env = mapOf(
            "KAKAO_DAPI_URL" to "http://127.0.0.1:28089/kakao",
            "KAKAO_NAVI_URL" to "http://127.0.0.1:28089/kakao-navi",
            "KAKAO_TIMEOUT" to "2s",
        )

        // when
        val props = bind(env)

        // then
        assertThat(props.kakao.dapiUrl).isEqualTo("http://127.0.0.1:28089/kakao")
        assertThat(props.kakao.naviUrl).isEqualTo("http://127.0.0.1:28089/kakao-navi")
        assertThat(props.kakao.timeout).isEqualTo(Duration.ofSeconds(2))
    }

    @Test
    fun `E2E 설정은 더미 키와 스텁 서버 주소로 카카오 호출을 돌린다`() {
        // given — 테스트 작업 디렉터리는 backend/ 다 (CI 도 같다)
        val e2eYml = Path.of("..", "scripts", "e2e", "application-e2e.yml").toAbsolutePath().normalize().toFile()
        assumeTrue(e2eYml.isFile, "E2E 설정 파일이 없다: $e2eYml")

        // when
        val props = bind(emptyMap(), ClassPathResource("application.yml"), FileSystemResource(e2eYml))

        // then
        assertThat(props.kakao.restApiKey).isEqualTo("e2e-kakao-key")
        assertThat(props.kakao.dapiUrl).isEqualTo("http://127.0.0.1:28089/kakao")
        assertThat(props.kakao.naviUrl).isEqualTo("http://127.0.0.1:28089/kakao-navi")
        assertThat(props.kakao.timeout).isEqualTo(Duration.ofSeconds(5))
    }

    /** application.yml 을 그대로 읽어 환경 변수만 바꿔 묶는다. 운영 기동과 같은 경로다 */
    private fun bind(env: Map<String, Any>, vararg extraYamls: Resource): ScoophubProperties {
        val environment = MockEnvironment()
        environment.propertySources.addFirst(SystemEnvironmentPropertySource("testEnv", env))
        // 앞에 둔 파일일수록 우선한다 — 운영처럼 추가 설정(application-e2e.yml)이 application.yml 을 덮어쓴다
        (extraYamls.toList() + ClassPathResource("application.yml")).forEach { yaml ->
            YamlPropertySourceLoader().load(yaml.description, yaml).forEach(environment.propertySources::addLast)
        }
        return Binder.get(environment).bind("scoophub", ScoophubProperties::class.java).get()
    }
}
