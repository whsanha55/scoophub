import { registerHooks } from "node:module";

// 계산기 lib(domains/calculators/lib)는 Next 경로 별칭(@/)과 확장자 없는 상대 import("./random")를 쓴다.
// node --experimental-strip-types는 둘 다 해석하지 못하므로, 테스트 프로세스 안에서만 src/ 아래의
// .ts/.tsx/index.ts 파일로 연결한다. lib 원본은 테스트 때문에 바꾸지 않는다.
// 사용법: 테스트 파일 상단에서 동적 import 전에 `import "./helpers/alias-hooks.mjs";`
const SRC_ROOT = new URL("../../src/", import.meta.url);
const HAS_EXTENSION = /\.[cm]?[jt]sx?$/;
const CANDIDATE_SUFFIXES = [".ts", ".tsx", "/index.ts"];

function resolveFirst(candidates, context, nextResolve) {
  let lastError;
  for (const candidate of candidates) {
    try {
      return nextResolve(candidate, context);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = new URL(specifier.slice(2), SRC_ROOT).href;
      return resolveFirst(
        CANDIDATE_SUFFIXES.map((suffix) => `${base}${suffix}`),
        context,
        nextResolve,
      );
    }
    if (specifier.startsWith(".") && !HAS_EXTENSION.test(specifier)) {
      return resolveFirst(
        CANDIDATE_SUFFIXES.map((suffix) => `${specifier}${suffix}`),
        context,
        nextResolve,
      );
    }
    return nextResolve(specifier, context);
  },
});
