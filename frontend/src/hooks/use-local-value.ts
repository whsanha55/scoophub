"use client";

import { useCallback, useSyncExternalStore } from "react";

// localStorage 값 + 같은 탭/다른 탭 갱신 구독. 게임 설정(판 회전 등)과 사는곳 비교 입력 이력에 쓴다.
const listeners = new Set<() => void>();
// 키마다 마지막으로 읽은 원문과 그 파싱 결과. 원문이 같으면 같은 객체를 돌려준다 — useSyncExternalStore 는
// 스냅샷이 매번 새 객체면 값이 바뀐 줄 알고 끝없이 다시 그린다(배열·객체 값).
const parsed = new Map<string, { raw: string; value: unknown }>();

function snapshot<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return defaultValue;
    const cached = parsed.get(key);
    if (cached?.raw === raw) return cached.value as T;
    const value = JSON.parse(raw) as T;
    parsed.set(key, { raw, value });
    return value;
  } catch {
    return defaultValue;
  }
}

export function useLocalValue<T>(key: string, defaultValue: T): [T, (v: T) => void] {
  const value = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      const onStorage = () => onChange();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener("storage", onStorage);
      };
    },
    () => snapshot(key, defaultValue),
    () => defaultValue,
  );
  const setValue = useCallback(
    (v: T) => {
      localStorage.setItem(key, JSON.stringify(v));
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, setValue];
}
