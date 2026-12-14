package com.scoophub.external.kakao

import com.scoophub.external.kakao.dto.KakaoAddress
import com.scoophub.external.kakao.dto.KakaoPlace
import com.scoophub.global.config.ScoophubProperties
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.startsWith
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.boot.restclient.test.autoconfigure.RestClientTest
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.header
import org.springframework.test.web.client.match.MockRestRequestMatchers.method
import org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withException
import org.springframework.test.web.client.response.MockRestResponseCreators.withServerError
import org.springframework.test.web.client.response.MockRestResponseCreators.withStatus
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess
import java.io.IOException

@RestClientTest(KakaoLocalClient::class)
@EnableConfigurationProperties(ScoophubProperties::class)
@TestPropertySource(properties = ["scoophub.kakao.rest-api-key=test-key"])
@Import(KakaoStubRestClientConfig::class)
class KakaoLocalClientTest @Autowired constructor(
    private val client: KakaoLocalClient,
    private val server: MockRestServiceServer,
) {
    @Test
    fun `키워드로 장소 10건을 요청해 이름 주소 좌표를 파싱한다`() {
        // given — queryParam 매처는 디코딩하지 않으므로 한글 값은 인코딩된 그대로 적는다
        server.expect(requestTo("$KEYWORD_SEARCH_URL?query=$ENCODED_KEYWORD_QUERY&size=10"))
            .andExpect(method(HttpMethod.GET))
            .andExpect(header("Authorization", "KakaoAK test-key"))
            .andExpect(queryParam("query", ENCODED_KEYWORD_QUERY))
            .andExpect(queryParam("size", "10"))
            .andRespond(withSuccess(KEYWORD_RESPONSE, MediaType.APPLICATION_JSON))

        // when
        val places = client.searchPlaces("봉천동 도서관")

        // then
        assertThat(places).containsExactly(
            KakaoPlace(
                placeName = "봉천동 작은도서관",
                addressName = "서울 관악구 봉천동 123-4",
                roadAddressName = "서울 관악구 봉천로 12",
                categoryName = "문화,예술 > 도서관 > 작은도서관",
                categoryGroupName = "문화시설",
                phone = "02-000-0000",
                lng = 126.9413,
                lat = 37.4826,
            ),
            KakaoPlace(
                placeName = "봉천동 주민센터",
                addressName = "서울 관악구 봉천동 500-1",
                roadAddressName = null,
                categoryName = "공공,사회기관 > 행정기관 > 주민센터",
                categoryGroupName = "공공기관",
                phone = null,
                lng = 126.9521,
                lat = 37.477,
            ),
        )
        server.verify()
    }

    @Test
    fun `주소 검색은 10건을 요청해 지번 행정구역 코드와 도로명 주소를 파싱한다`() {
        // given
        server.expect(requestTo("$ADDRESS_SEARCH_URL?query=$ENCODED_ADDRESS_QUERY&size=10"))
            .andExpect(header("Authorization", "KakaoAK test-key"))
            .andRespond(withSuccess(ADDRESS_RESPONSE, MediaType.APPLICATION_JSON))

        // when
        val addresses = client.searchAddresses("관악구")

        // then
        assertThat(addresses).containsExactly(
            KakaoAddress(
                addressName = "서울 관악구 봉천동",
                roadAddressName = null,
                addressType = "REGION",
                region1DepthName = "서울",
                region2DepthName = "관악구",
                region3DepthName = "봉천동",
                bCode = "1168051000",
                lng = 126.9413,
                lat = 37.4826,
            ),
            KakaoAddress(
                addressName = "서울 관악구 봉천로 12",
                roadAddressName = "서울 관악구 봉천로 12",
                addressType = "ROAD_ADDR",
                region1DepthName = "서울",
                region2DepthName = "관악구",
                region3DepthName = "봉천동",
                bCode = "1168051000",
                lng = 126.942,
                lat = 37.483,
            ),
        )
        server.verify()
    }

    @Test
    fun `검색 결과가 없으면 빈 목록을 반환한다`() {
        // given
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/local/search/keyword.json")))
            .andRespond(withSuccess("""{"documents":[]}""", MediaType.APPLICATION_JSON))
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/local/search/address.json")))
            .andRespond(withSuccess("""{"documents":[]}""", MediaType.APPLICATION_JSON))

        // when
        val places = client.searchPlaces("없는장소")
        val addresses = client.searchAddresses("없는주소")

        // then
        assertThat(places).isEmpty()
        assertThat(addresses).isEmpty()
        server.verify()
    }

    @Test
    fun `429 응답은 상태 코드 429 를 담은 예외로 바뀐다`() {
        // given — 무료 할당량(하루 1,000건)을 넘기면 429 가 온다
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/local/search/keyword.json")))
            .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).body("""{"errorType":"TooManyRequests"}"""))

        // when
        val exception = assertThrows<KakaoApiException> { client.searchPlaces("봉천동") }

        // then
        assertThat(exception.statusCode).isEqualTo(429)
    }

    @Test
    fun `500 응답은 상태 코드 500 을 담은 예외로 바뀐다`() {
        // given
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/local/search/address.json")))
            .andRespond(withServerError())

        // when
        val exception = assertThrows<KakaoApiException> { client.searchAddresses("봉천동") }

        // then
        assertThat(exception.statusCode).isEqualTo(500)
    }

    @Test
    fun `호출 실패 예외의 메시지에는 키와 좌표 이름이 담긴 요청 주소가 남지 않는다`() {
        // given — RestClient 예외 메시지에는 요청 URL 통째가 들어 있다
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/local/search/keyword.json")))
            .andRespond(
                withException(
                    IOException("I/O error on GET request for \"$KEYWORD_SEARCH_URL?query=봉천동&size=10\""),
                ),
            )
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/local/search/keyword.json")))
            .andRespond(withStatus(HttpStatus.UNAUTHORIZED))

        // when
        val ioFailure = assertThrows<KakaoApiException> { client.searchPlaces("봉천동") }
        val unauthorized = assertThrows<KakaoApiException> { client.searchPlaces("봉천동") }

        // then — 원인 종류는 알 수 있게, 요청 내용은 없이
        assertThat(ioFailure.statusCode).isNull()
        assertThat(ioFailure.message).contains("IOException")
        assertThat(unauthorized.statusCode).isEqualTo(401)
        for (message in listOf(ioFailure.message, unauthorized.message)) {
            assertThat(message).doesNotContain("test-key")
            assertThat(message).doesNotContain("봉천동")
            assertThat(message).doesNotContain("query=")
        }
    }

    @Test
    fun `응답 본문이 없으면 상태 코드 없는 예외로 바뀐다`() {
        // given
        server.expect(requestTo(startsWith("https://dapi.kakao.com/v2/local/search/keyword.json")))
            .andRespond(withSuccess("", MediaType.APPLICATION_JSON))

        // when
        val exception = assertThrows<KakaoApiException> { client.searchPlaces("봉천동") }

        // then
        assertThat(exception.statusCode).isNull()
    }
}

private const val KEYWORD_SEARCH_URL = "https://dapi.kakao.com/v2/local/search/keyword.json"
private const val ADDRESS_SEARCH_URL = "https://dapi.kakao.com/v2/local/search/address.json"
private const val ENCODED_KEYWORD_QUERY = "%EB%B4%89%EC%B2%9C%EB%8F%99%20%EB%8F%84%EC%84%9C%EA%B4%80"
private const val ENCODED_ADDRESS_QUERY = "%EA%B4%80%EC%95%85%EA%B5%AC"

private val KEYWORD_RESPONSE = """
    {
      "meta": {"total_count": 2, "pageable_count": 2, "is_end": true},
      "documents": [
        {
          "place_name": "봉천동 작은도서관",
          "address_name": "서울 관악구 봉천동 123-4",
          "road_address_name": "서울 관악구 봉천로 12",
          "category_name": "문화,예술 > 도서관 > 작은도서관",
          "category_group_name": "문화시설",
          "phone": "02-000-0000",
          "x": "126.9413",
          "y": "37.4826"
        },
        {
          "place_name": "봉천동 주민센터",
          "address_name": "서울 관악구 봉천동 500-1",
          "road_address_name": "",
          "category_name": "공공,사회기관 > 행정기관 > 주민센터",
          "category_group_name": "공공기관",
          "phone": "",
          "x": "126.9521",
          "y": "37.4770"
        }
      ]
    }
""".trimIndent()

private val ADDRESS_RESPONSE = """
    {
      "documents": [
        {
          "address_name": "서울 관악구 봉천동",
          "address_type": "REGION",
          "x": "126.9413",
          "y": "37.4826",
          "address": {
            "address_name": "서울 관악구 봉천동",
            "region_1depth_name": "서울",
            "region_2depth_name": "관악구",
            "region_3depth_name": "봉천동",
            "b_code": "1168051000"
          },
          "road_address": null
        },
        {
          "address_name": "서울 관악구 봉천로 12",
          "address_type": "ROAD_ADDR",
          "x": "126.9420",
          "y": "37.4830",
          "address": {
            "address_name": "서울 관악구 봉천동 123-4",
            "region_1depth_name": "서울",
            "region_2depth_name": "관악구",
            "region_3depth_name": "봉천동",
            "b_code": "1168051000"
          },
          "road_address": {
            "address_name": "서울 관악구 봉천로 12",
            "region_1depth_name": "서울",
            "region_2depth_name": "관악구",
            "region_3depth_name": "봉천동",
            "road_name": "봉천로"
          }
        }
      ]
    }
""".trimIndent()
