import { readFile } from "node:fs/promises";

// 프론트 소유 경로 — proxy(API_REWRITE_EXCLUDE)가 백엔드로 넘기지 않는다.
// 호스트의 분석 파이프라인(~/.hermes/scripts/quant_prob)이 매일 쓴 dashboard.json 을 읽기 전용 볼륨으로 그대로 내려준다.
const DATA_FILE = process.env.QUANT_DATA_FILE ?? "/data/quant/out/dashboard.json";
// 로컬 개발(next dev 를 호스트에서 돌릴 때)은 홈 디렉터리의 결과 파일을 쓴다
const LOCAL_FALLBACK = `${process.env.HOME ?? ""}/.hermes/data/quant/out/dashboard.json`;

export async function GET() {
  for (const file of [DATA_FILE, LOCAL_FALLBACK]) {
    if (!file) continue;
    try {
      const raw = await readFile(file, "utf8");
      return Response.json(JSON.parse(raw), { headers: { "cache-control": "no-store" } });
    } catch {
      // 다음 후보
    }
  }
  return Response.json({ detail: "아직 생성된 확률 분석 결과가 없습니다" }, { status: 404 });
}
