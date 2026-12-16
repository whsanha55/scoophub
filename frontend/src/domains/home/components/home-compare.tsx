"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocalValue } from "@/hooks/use-local-value";
import { homeApi } from "../lib/api";
import { conditionsSummary } from "../lib/format";
import { pointFromHistory, toHistoryPoint, toTimetablePoint } from "../lib/forms";
import type { PointItem } from "../lib/forms";
import { HISTORY_STORAGE_KEY, appendHistory, parseHistory, storedHistory } from "../lib/history";
import type { HistoryEntry } from "../lib/history";
import type { KakaoMapProps } from "../lib/kakao-map";
import { RequestSequence } from "../lib/request-sequence";
import { DEFAULT_CONDITIONS } from "../lib/timetable";
import type { Conditions } from "../lib/timetable";
import type { Timetable, TimetablePoint, TimetableRequest } from "../types";
import { ConditionPanel } from "./condition-panel";
import { HistoryPanel } from "./history-panel";
import { PointList } from "./point-list";
import { TimetableView } from "./timetable-view";

// 받은 시간표와 그때의 요청. 이름은 요청에서 읽는다 — 입력을 고쳐도 표는 부른 때의 이름 그대로 남는다.
interface TimetableResult {
  request: TimetableRequest;
  timetable: Timetable;
}

// 목록 줄의 React key. 화면 안에서만 쓰여 저장하지 않는다.
let keySeed = 0;
const newKey = () => {
  keySeed += 1;
  return `point-${keySeed}`;
};

const toItems = (points: TimetablePoint[] = []) => points.map((point) => pointFromHistory(point, newKey()));

// 사는곳 비교 화면: 핀·목적지 입력 → "이동 시간 계산" → 시간표·접근 구간·조건과 순위. 서버는 아무것도 저장하지 않고,
// 입력과 조건은 버튼을 누를 때마다 이 브라우저의 이력(localStorage)에 남는다.
export function HomeCompare({ kakaoJsKey, kakaoJsSdkUrl }: KakaoMapProps) {
  const [storedValue, setStoredValue] = useLocalValue<unknown>(HISTORY_STORAGE_KEY, null);
  const history = useMemo(() => parseHistory(storedValue), [storedValue]);
  // 화면을 열면 가장 최근 이력의 입력·조건으로 시작한다(시간표는 부르지 않는다). 이 화면은 로그인 확인 뒤에
  // 마운트돼(where-to-live-page) 첫 렌더부터 localStorage 값을 읽으므로 effect 없이 초기값으로 넣는다.
  const [pins, setPins] = useState<PointItem[]>(() => toItems(history[0]?.pins));
  const [destinations, setDestinations] = useState<PointItem[]>(() => toItems(history[0]?.destinations));
  const [conditions, setConditions] = useState<Conditions>(() => history[0]?.conditions ?? DEFAULT_CONDITIONS);
  const [result, setResult] = useState<TimetableResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 이력을 되살리면 진행 중이던 요청의 응답은 받지 않는다(lib/request-sequence).
  const [requests] = useState(() => new RequestSequence());

  const kakaoCalls = pins.length + destinations.length;
  const canRun = pins.length > 0 && destinations.length > 0 && !loading;
  // 조건 패널은 결과가 있어야 보여서, 계산 전에는 기본값과 다른 조건을 버튼 위에 한 줄로 보인다.
  // 특정 대상의 이름은 다른 축의 입력 목록에서 읽는다(대상이 목록 밖이면 그 조건은 걸리지 않으니 쓰지 않는다).
  const summary = conditionsSummary(conditions, conditions.axis === "pins" ? destinations : pins);

  const showTimetable = async () => {
    if (!canRun) return;
    const request: TimetableRequest = {
      pins: pins.map(toTimetablePoint),
      destinations: destinations.map(toTimetablePoint),
    };
    setStoredValue(
      storedHistory(
        appendHistory(history, {
          savedAt: new Date().toISOString(),
          pins: pins.map(toHistoryPoint),
          destinations: destinations.map(toHistoryPoint),
          conditions,
        }),
      ),
    );
    const id = requests.next();
    setLoading(true);
    setError(null);
    try {
      const timetable = await homeApi.timetable(request);
      if (requests.isCurrent(id)) setResult({ request, timetable });
    } catch (err) {
      if (requests.isCurrent(id)) setError(err instanceof Error ? err.message : "시간표 조회 실패");
    } finally {
      if (requests.isCurrent(id)) setLoading(false);
    }
  };

  // 이력의 입력·조건을 입력칸에 되살린다. 지난 시간표는 다른 입력의 것이라 치운다.
  const restore = (entry: HistoryEntry) => {
    requests.next();
    setPins(toItems(entry.pins));
    setDestinations(toItems(entry.destinations));
    setConditions(entry.conditions);
    setResult(null);
    setLoading(false);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">사는곳 비교</h1>
        <p className="text-sm text-muted-foreground">
          핀(출발하는 곳)과 목적지를 넣고 지하철 기준 이동 시간을 한 표로 비교해요.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <PointList
          kindLabel="핀"
          description="출발하는 곳 — 각자 사는 곳이나 후보 집"
          namePlaceholder="예: 판교 백현동 아파트"
          items={pins}
          onChange={setPins}
          newKey={newKey}
          kakaoJsKey={kakaoJsKey}
          kakaoJsSdkUrl={kakaoJsSdkUrl}
        />
        <PointList
          kindLabel="목적지"
          description="가는 곳 — 직장이나 모임 후보 장소"
          namePlaceholder="예: 회사"
          items={destinations}
          onChange={setDestinations}
          newKey={newKey}
          kakaoJsKey={kakaoJsKey}
          kakaoJsSdkUrl={kakaoJsSdkUrl}
        />
      </div>

      <div className="space-y-2">
        {/* 자리를 늘 잡아 둔다(한 줄 높이) — 조건을 고칠 때 줄이 생겼다 사라지면 버튼과 그 아래가 움직인다 */}
        <p className="min-h-5 text-sm text-muted-foreground">
          {summary !== null && (
            <>
              <span className="font-medium text-foreground">조건</span> {summary}
            </>
          )}
        </p>
        <Button onClick={() => void showTimetable()} disabled={!canRun} className="cursor-pointer">
          {loading ? "이동 시간 계산 중…" : "이동 시간 계산"}
        </Button>
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          <li>카카오 길찾기를 핀 수 + 목적지 수(= {kakaoCalls}건)만큼 부릅니다.</li>
          <li>역까지 1.2km가 넘는 점의 대중교통 접근 시간은 조회 시각 기준이에요.</li>
          {(pins.length === 0 || destinations.length === 0) && <li>핀과 목적지를 하나 이상씩 넣어 주세요.</li>}
        </ul>
      </div>

      <HistoryPanel entries={history} onRestore={restore} />

      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {loading && result === null && (
        <div className="space-y-3" aria-busy="true" aria-label="이동 시간 계산 중">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      )}

      {result !== null && (
        <div className={loading ? "space-y-6 opacity-60" : "space-y-6"} aria-busy={loading}>
          <TimetableView request={result.request} timetable={result.timetable} />
          <ConditionPanel
            conditions={conditions}
            onChange={setConditions}
            request={result.request}
            timetable={result.timetable}
          />
        </div>
      )}
    </div>
  );
}
