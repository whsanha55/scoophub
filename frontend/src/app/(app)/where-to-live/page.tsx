import { connection } from "next/server";
import { WhereToLivePage } from "@/domains/home/components/where-to-live-page";

export default async function WhereToLiveRoute() {
  // 카카오 JavaScript 키는 컨테이너의 실행 환경 변수라 요청 때 읽는다. 정적으로 미리 그린 페이지에는 빌드 때의 값이
  // 그대로 박혀서, 동적으로 그리지 않으면 배포 환경 변수를 넣어도 지도가 뜨지 않는다.
  await connection();
  return (
    <WhereToLivePage
      kakaoJsKey={process.env.KAKAO_JS_KEY ?? ""}
      // 빈 값이면 undefined — 기본 주소(dapi.kakao.com)를 쓰게. 빈 문자열을 넘기면 상대 경로 스크립트를 부르게 된다.
      kakaoJsSdkUrl={process.env.KAKAO_JS_SDK_URL || undefined}
    />
  );
}
