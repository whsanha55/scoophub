export interface CharCountResult {
  /** 공백 포함 글자수 (코드포인트 기준, 서로게이트 처리) */
  length: number;
  /** 공백 제외 글자수 */
  lengthNoSpace: number;
  /** grapheme cluster 수 — 한글 조합·이모지 정확 (Intl.Segmenter) */
  grapheme: number;
  /** 단어수 ( Intl.Segmenter word ) */
  words: number;
  /** 줄수 */
  lines: number;
  /** UTF-8 바이트수 */
  bytes: number;
}

/**
 * 텍스트의 글자수/단어수/줄수/바이트수 카운트.
 * Intl.Segmenter 기반 — 한글 조합형·이모지 grapheme을 1글자로 정확히 셈.
 */
export function countChars(text: string): CharCountResult {
  if (!text) {
    return {
      length: 0,
      lengthNoSpace: 0,
      grapheme: 0,
      words: 0,
      lines: 0,
      bytes: 0,
    };
  }

  const codePoints = [...text];
  const length = codePoints.length;
  const lengthNoSpace = [...text.replace(/\s/g, "")].length;

  const graphemeSegmenter = new Intl.Segmenter("ko", {
    granularity: "grapheme",
  });
  const grapheme = [...graphemeSegmenter.segment(text)].length;

  const wordSegmenter = new Intl.Segmenter("ko", { granularity: "word" });
  const words = [...wordSegmenter.segment(text)].filter(
    (s) => s.isWordLike
  ).length;

  const lines = text.split("\n").length;
  const bytes = new TextEncoder().encode(text).length;

  return { length, lengthNoSpace, grapheme, words, lines, bytes };
}
