"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocalValue } from "@/hooks/use-local-value";
import { homeApi } from "../lib/api";
import { conditionsSummary } from "../lib/format";
import { inputFromEntry, toHistoryPoint, toTimetablePoint } from "../lib/forms";
import type { PointItem } from "../lib/forms";
import { HISTORY_STORAGE_KEY, appendHistory, parseHistory, storedHistory } from "../lib/history";
import type { KakaoMapProps } from "../lib/kakao-map";
import { RequestSequence } from "../lib/request-sequence";
import { decodeShareState, encodeShareState } from "../lib/share-link";
import type { SharedState } from "../lib/share-link";
import type { Conditions } from "../lib/timetable";
import type { Timetable, TimetableRequest } from "../types";
import { ConditionPanel } from "./condition-panel";
import { HistoryPanel } from "./history-panel";
import { PointList } from "./point-list";
import { TimetableView } from "./timetable-view";

// 받은 시간표와 그때의 요청. 이름은 요청에서 읽는다 — 입력을 고쳐도 표는 부른 때의 이름 그대로 남는다.
// id 는 요청 번호 — 시간표마다 바뀌어 화면의 React key 로 쓰이고, 그래서 '—' 칸의 추정 상태는 다시 계산하면 지워진다.
interface TimetableResult {
  id: number;
  request: TimetableRequest;
  timetable: Timetable;
}

// 목록 줄의 React key. 화면 안에서만 쓰여 저장하지 않는다.
let keySeed = 0;
const newKey = () => {
  keySeed += 1;
  return `point-${keySeed}`;
};

// 링크 복사 안내가 사라지기까지의 시간.
const SHARE_STATUS_MS = 4000;
// 클립보드를 쓸 수 없을 때(보안 접속이 아님·권한 거부)의 안내. 주소는 읽기 전용 칸에 보여 직접 복사하게 한다.
const MANUAL_COPY_MESSAGE = "아래 주소를 복사하세요";

// 링크 복사 안내. manualUrl 은 클립보드를 쓸 수 없어 직접 복사하게 보여 주는 주소다(그때만 있다).
interface ShareNotice {
  message: string;
  manualUrl: string | null;
}

// 주소 해시(#s=…)에 담긴 입력. 이 화면은 로그인 확인 뒤에 클라이언트에서 마운트되므로(where-to-live-page) 첫 렌더에서
// 주소를 읽는다. 못 읽는 해시는 null(조용히 무시하고 최근 이력으로 간다).
function readSharedState(): SharedState | null {
  if (typeof window === "undefined") return null;
  return decodeShareState(window.location.hash);
}

// 적용한 해시를 주소에서 지운다 — 남아 있으면 입력을 고친 뒤 새로고침할 때 옛 입력이 다시 채워진다. replaceState 라
// 기록에 새 항목을 쌓지 않는다. 검색어와 프레임워크가 남긴 history.state 는 그대로 둔다(null 이 덮어쓰지 않게).
function clearHash() {
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

// 사는곳 비교 화면: 핀·목적지 입력 → "이동 시간 계산" → 시간표·접근 구간·조건과 순위. 서버는 아무것도 저장하지 않고,
// 입력과 조건은 버튼을 누를 때마다 이 브라우저의 이력(localStorage)에 남는다. 다른 기기로는 "이 입력 링크 복사"로
// 주소 해시에 담아 넘긴다.
export function HomeCompare({ kakaoJsKey, kakaoJsSdkUrl }: KakaoMapProps) {
  const [storedValue, setStoredValue] = useLocalValue<unknown>(HISTORY_STORAGE_KEY, null);
  const history = useMemo(() => parseHistory(storedValue), [storedValue]);
  // 화면을 열면 입력 링크(#s=…)의 입력이 있으면 그것으로, 없으면 가장 최근 이력의 입력·조건으로 시작한다(시간표는
  // 부르지 않는다). 첫 렌더부터 localStorage 값과 주소를 읽으므로 effect 없이 초기값으로 넣는다.
  const [shared] = useState(readSharedState);
  const [initial] = useState(() => inputFromEntry(shared ?? history[0] ?? null, newKey));
  const [pins, setPins] = useState<PointItem[]>(() => initial.pins);
  const [destinations, setDestinations] = useState<PointItem[]>(() => initial.destinations);
  const [conditions, setConditions] = useState<Conditions>(() => initial.conditions);
  const [result, setResult] = useState<TimetableResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 이력을 되살리면 진행 중이던 요청의 응답은 받지 않는다(lib/request-sequence).
  const [requests] = useState(() => new RequestSequence());
  const [shareNotice, setShareNotice] = useState<ShareNotice | null>(null);
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 링크의 입력을 입력칸에 넣는다(열 때와 같은 길, inputFromEntry). 지난 시간표는 다른 입력의 것이라 치운다 —
  // 이력을 고를 때와 링크를 다시 적용할 때(hashchange) 쓴다.
  const restore = useCallback(
    (entry: SharedState) => {
      requests.next();
      const input = inputFromEntry(entry, newKey);
      setPins(input.pins);
      setDestinations(input.destinations);
      setConditions(input.conditions);
      setResult(null);
      setLoading(false);
      setError(null);
    },
    [requests],
  );

  // 열 때 적용한 해시는 지운다. 읽지 못한 해시는 건드리지 않는다.
  useEffect(() => {
    if (shared !== null) clearHash();
  }, [shared]);

  // 같은 탭에 링크를 붙여넣으면 해시만 바뀌고 페이지는 다시 열리지 않는다(hashchange). 그 입력도 적용한다.
  useEffect(() => {
    const applyHash = () => {
      const next = decodeShareState(window.location.hash);
      if (next === null) return;
      restore(next);
      clearHash();
    };
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [restore]);

  useEffect(
    () => () => {
      if (shareTimer.current !== null) clearTimeout(shareTimer.current);
    },
    [],
  );

  // 안내는 잠깐 보였다가 사라진다. 다시 누르면 앞 안내의 타이머를 거둔다. 직접 복사 안내는 주소 칸이 있는 동안 남는다.
  const showNotice = (notice: ShareNotice) => {
    if (shareTimer.current !== null) clearTimeout(shareTimer.current);
    setShareNotice(notice);
    shareTimer.current =
      notice.manualUrl === null ? setTimeout(() => setShareNotice(null), SHARE_STATUS_MS) : null;
  };

  // 지금 입력을 주소 해시에 담은 링크를 클립보드에 복사한다. 서버로 보내는 것은 없다.
  const copyShareLink = async () => {
    const encoded = encodeShareState({
      pins: pins.map(toHistoryPoint),
      destinations: destinations.map(toHistoryPoint),
      conditions,
    });
    if (encoded === null) {
      showNotice({ message: "이 입력은 링크로 못 실어요", manualUrl: null });
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}#${encoded}`;
    // 클립보드는 보안 접속(https·localhost)에서만 있고(navigator.clipboard) 권한을 거부될 수 있다.
    // 그때는 주소를 보여 직접 복사하게 한다.
    const clipboard = navigator.clipboard;
    const copied = clipboard !== undefined && (await clipboard.writeText(url).then(() => true, () => false));
    showNotice(copied ? { message: "링크를 복사했어요", manualUrl: null } : { message: MANUAL_COPY_MESSAGE, manualUrl: url });
  };

  const kakaoCalls = pins.length + destinations.length;
  const canRun = pins.length > 0 && destinations.length > 0 && !loading;
  // 둘 다 비어 있으면 링크가 빈 입력만 담는다 — 받는 쪽의 자동 입력을 빈 목록으로 덮어쓰므로 링크를 만들지 않는다.
  const canShare = pins.length > 0 || destinations.length > 0;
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
      if (requests.isCurrent(id)) setResult({ id, request, timetable });
    } catch (err) {
      if (requests.isCurrent(id)) setError(err instanceof Error ? err.message : "시간표 조회 실패");
    } finally {
      if (requests.isCurrent(id)) setLoading(false);
    }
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
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => void showTimetable()} disabled={!canRun} className="cursor-pointer">
            {loading ? "이동 시간 계산 중…" : "이동 시간 계산"}
          </Button>
          <Button variant="outline" onClick={() => void copyShareLink()} disabled={!canShare} className="cursor-pointer">
            이 입력 링크 복사
          </Button>
        </div>
        {/* 안내 줄. 자리를 늘 잡아 둔다(한 줄 높이) — 버튼 옆에 두면 390px 에서 접혀 아래가 움직인다.
            영역을 늘 두어야 보조 기기가 바뀐 글자를 읽는다 */}
        <p role="status" className="min-h-5 text-sm text-muted-foreground">
          {shareNotice?.message}
        </p>
        {/* 클립보드를 쓸 수 없을 때: 주소를 보여 직접 복사하게 한다. 칸이 생기며 Focus 를 받아 전체가 선택된다 */}
        {shareNotice?.manualUrl != null && (
          <Input
            readOnly
            autoFocus
            value={shareNotice.manualUrl}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="입력 링크 주소"
            className="font-mono text-xs"
          />
        )}
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          <li>카카오 길찾기를 핀 수 + 목적지 수(= {kakaoCalls}건)만큼 부릅니다.</li>
          <li>역까지 1.2km가 넘는 점의 대중교통 접근 시간은 조회 시각 기준이에요.</li>
          <li>지하철로 이어지지 않은 칸은 &quot;대중교통 추정 보기&quot;를 누른 칸만 카카오 대중교통(버스 포함)을 1건 부릅니다.</li>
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
          {/* 다시 계산 중에는 추정 버튼을 막는다 — 그때 누른 값은 새 시간표와 함께 버려지는데 카카오 호출은 그대로 쓰인다 */}
          <TimetableView
            key={result.id}
            request={result.request}
            timetable={result.timetable}
            recalculating={loading}
          />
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
