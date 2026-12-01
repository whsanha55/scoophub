/**
 * crypto.getRandomValues 기반 안전 난수 유틸.
 * 보안이 중요한 도구(비밀번호, 로또)에 사용. 게임용(룰렛·사다리)은 Math.random.
 */

/** 0 이상 max 미만 정수. rejection sampling으로 모듈로 편향 제거. */
export function secureRandomInt(max: number): number {
  if (max <= 0) return 0;
  const limit = Math.floor(0x100000000 / max) * max;
  const arr = new Uint32Array(1);
  let v = 0;
  do {
    crypto.getRandomValues(arr);
    v = arr[0];
  } while (v >= limit);
  return v % max;
}

/** 배열 Fisher-Yates 셔플 (crypto). 원본 보존, 새 배열 반환. */
export function secureShuffle<T>(arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
