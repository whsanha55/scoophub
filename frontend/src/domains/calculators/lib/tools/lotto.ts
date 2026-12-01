import { secureShuffle } from "./random";

/** 로또 6/45 — 1~45 중 중복 없는 6개를 오름차순으로 반환 (crypto 셔플). */
export function generateLotto(): number[] {
  const pool = Array.from({ length: 45 }, (_, i) => i + 1);
  return secureShuffle(pool).slice(0, 6).sort((a, b) => a - b);
}
