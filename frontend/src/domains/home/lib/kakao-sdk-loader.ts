// Kakao Maps Javascript SDK 를 페이지에 늦게 불러온다. 대화창이 열려 PlaceSearch 가 처음 마운트될 때 불러오고, 한
// 페이지에 스크립트는 하나다(모듈 단위 약속 하나). 결과도 페이지에서 한 번이다 — 준비됨은 계속 쓰고, 실패·시간 초과는
// 새로고침 전까지 그대로라 대화창을 다시 열어도 스크립트를 다시 부르지 않는다.
// 브라우저 전용(DOM)이라 node:test 는 상태 판단(lib/kakao-map kakaoSdkReducer)만 본다. 저장소에 자동 브라우저 시험은
// 없다 — 로더와 훅(use-place-map)은 가짜 SDK(scripts/e2e/stub/__files/kakao-map-sdk.js)를 띄운 브라우저에서 수동으로
// 확인한다.
import type { KakaoMaps } from "@/types/kakao-maps";
import type { KakaoSdkResult } from "./kakao-map";

// 스크립트 내려받기와 kakao.maps.load 초기화를 합쳐 기다리는 한계. 등록하지 않은 도메인에서는 SDK 가 alert 를 띄우고
// 초기화 콜백을 부르지 않아서, 이 시간이 지나면 실패로 본다.
export const KAKAO_SDK_TIMEOUT_MS = 10_000;

let settled: { url: string; result: KakaoSdkResult } | null = null;
let inflight: { url: string; promise: Promise<KakaoSdkResult> } | null = null;

// 이 주소로 이미 끝난 결과. 없으면 null.
export function loadedKakaoSdk(url: string): KakaoSdkResult | null {
  return settled?.url === url ? settled.result : null;
}

export function loadKakaoSdk(url: string): Promise<KakaoSdkResult> {
  const done = loadedKakaoSdk(url);
  if (done !== null) return Promise.resolve(done);
  if (inflight?.url === url) return inflight.promise;
  const promise = injectScript(url).then((result) => {
    settled = { url, result };
    return result;
  });
  inflight = { url, promise };
  const release = () => {
    if (inflight?.promise === promise) inflight = null;
  };
  // injectScript 는 거부하지 않지만(실패도 결과로 넘긴다), 혹시 거부하면 다음 마운트에서 다시 시도할 수 있게 자리를 비운다.
  void promise.then(release, release);
  return promise;
}

function injectScript(url: string): Promise<KakaoSdkResult> {
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    let finished = false;
    const finish = (result: KakaoSdkResult) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      script.remove();
      finish({ status: "timed out" });
    }, KAKAO_SDK_TIMEOUT_MS);
    script.onerror = () => {
      script.remove();
      finish({ status: "failed" });
    };
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (maps === undefined) {
        script.remove();
        finish({ status: "failed" });
        return;
      }
      try {
        // 두 번째 인자(오류 콜백)는 공식 문서에 적혀 있지 않은 사용법이다. 실제 실패(내려받기 오류·등록 안 된 도메인처럼
        // 콜백을 아예 부르지 않는 경우)는 10초 시간 초과가 잡고, SDK 가 오류 콜백을 부르면 그때 실패로 넘어간다.
        maps.load(
          () => finish(readyResult() ?? { status: "failed" }),
          () => finish({ status: "failed" }),
        );
      } catch {
        script.remove();
        finish({ status: "failed" });
      }
    };
    document.head.appendChild(script);
  });
}

// 초기화가 끝나면 지도·마커 생성자와 services 가 채워진다. 끝나기 전이나 엉뚱한 스크립트가 올라온 경우에는 없다.
function readyResult(): KakaoSdkResult | null {
  const maps = window.kakao?.maps;
  if (maps === undefined || !isKakaoMaps(maps)) return null;
  return { status: "ready", maps };
}

function isKakaoMaps(maps: Partial<KakaoMaps>): maps is KakaoMaps {
  return (
    typeof maps.Map === "function" &&
    typeof maps.LatLng === "function" &&
    typeof maps.Marker === "function" &&
    typeof maps.event?.addListener === "function" &&
    typeof maps.event.removeListener === "function" &&
    typeof maps.services?.Geocoder === "function" &&
    typeof maps.services.Status?.OK === "string"
  );
}
