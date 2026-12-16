import { useEffect, useId, useReducer, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { homeApi } from "../lib/api";
import {
  EMPTY_ESTIMATES,
  ESTIMATE_RETRY_LABEL,
  IDLE_ESTIMATE,
  blockedNotice,
  blockedReason,
  cellKey,
  estimateBasisLabel,
  estimateButtonLabel,
  estimateFailureLabel,
  estimateHasRetry,
  estimateReducer,
  estimateValueLabel,
  failureMessage,
  failureStatus,
} from "../lib/estimate";
import type { EstimateState, EstimateStates } from "../lib/estimate";
import { accessMethodLabel, formatAggregateMinutes, formatDistance, kakaoTransitUrl, routeSummary } from "../lib/format";
import { aggregate, columnCells, hasEstimatedAccess, rowCells } from "../lib/timetable";
import type { Aggregate } from "../lib/timetable";
import type { Access, PointTimes, Timetable, TimetableCell, TimetablePoint, TimetableRequest } from "../types";

const AGGREGATE_COLUMNS = [
  { key: "max", label: "최대" },
  { key: "avg", label: "평균" },
  { key: "sum", label: "합계" },
  { key: "diff", label: "차이" },
] as const;

const MISSING_NOTE = "연결 없는 칸 있음";

// 줄 사이 가로줄. 칸마다 그린다 — border-separate 표에서는 tr 의 테두리가 그려지지 않는다.
const ROW_BORDER = "border-b border-border";
// 좁은 화면: 표가 래퍼 안에서 가로로 넘어갈 때 첫 열(핀 이름)은 제자리에 둔다. 배경은 칸마다 불투명한 색을 덧붙인다 —
// 비치면 넘어가는 칸이 글자 뒤로 보인다. 표를 border-separate 로 두었으니 칸의 테두리(오른쪽·아래 가장자리)는 칸과
// 함께 움직인다. border-collapse 였다면 표가 그리는 가로줄이 불투명한 첫 열 칸(위치가 있는 칸, 나중에 그려진다)에 가렸을 것이다.
const STICKY_FIRST_COLUMN = "sticky left-0 z-10 border-r border-border";
// 표 아래 집계 줄의 바탕. bg-muted/40 은 반투명해서 고정된 첫 열 칸 아래로 칸이 비치므로, 같은 색을 배경색과 섞어 불투명하게 만든다.
const FOOTER_BACKGROUND = "bg-[color-mix(in_oklab,var(--muted)_40%,var(--background))]";

function AccessText({ access }: { access: Access }) {
  return (
    <>
      {access.station.name} · 직선 {formatDistance(access.station.distance_m)} · {accessMethodLabel(access.method)}{" "}
      {access.minutes}분
    </>
  );
}

// 점 하나의 후보 역: 가장 가까운 역(카카오로 잰 시간)과, 걸어갈 만한 다른 역(추정).
function AccessLine({ point, times }: { point: TimetablePoint; times: PointTimes }) {
  const [nearest, ...others] = times.candidates;
  if (nearest === undefined) return null;
  return (
    <li className="text-sm">
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium [overflow-wrap:anywhere]">{point.name}</span>
        <span className="text-muted-foreground">
          <AccessText access={nearest} />
        </span>
      </span>
      {others.length > 0 && (
        <span className="block text-xs text-muted-foreground">
          다른 후보:{" "}
          {others.map((access, index) => (
            <span key={access.station.id}>
              {index > 0 && ", "}
              <AccessText access={access} />
            </span>
          ))}
        </span>
      )}
    </li>
  );
}

// 접근 구간: 점마다 후보 역, 직선거리, 접근 방법과 시간. 칸은 이 중 가장 빠른 조합을 쓴다.
function AccessSection({ request, timetable }: { request: TimetableRequest; timetable: Timetable }) {
  return (
    <section aria-label="접근 구간" className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1">
        <h3 className="text-sm font-medium">핀 → 가까운 역</h3>
        <ul className="space-y-1">
          {timetable.pins.map((pin, index) => {
            const point = request.pins[index];
            return point === undefined ? null : <AccessLine key={index} point={point} times={pin} />;
          })}
        </ul>
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-medium">목적지 → 가까운 역</h3>
        <ul className="space-y-1">
          {timetable.destinations.map((destination, index) => {
            const point = request.destinations[index];
            return point === undefined ? null : <AccessLine key={index} point={point} times={destination} />;
          })}
        </ul>
      </div>
    </section>
  );
}

// 카카오맵 대중교통 길찾기(버스 포함)를 새 탭으로 연다. 지하철로 이어지지 않는 칸에서도 경로를 볼 수 있다.
function KakaoMapLink({ from, to }: { from: TimetablePoint; to: TimetablePoint }) {
  return (
    <a
      href={kakaoTransitUrl(from, to)}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
    >
      카카오맵<span className="sr-only">에서 {from.name} → {to.name} 길찾기 (새 탭)</span>
    </a>
  );
}

// 칸의 추정 상태와 버튼에 필요한 것들. onEstimate 는 처음 누를 때와 '다시 시도' 둘 다 부른다.
// disabled 는 이 칸의 버튼을 누를 수 없다는 뜻(시간표를 다시 계산 중이거나 막힌 이유가 있다).
// blockedReason 은 막힌 이유(429·상한)다 — 표 위 한 줄(noticeId)에 같은 글자가 있어 버튼은 그것을 설명으로 가리킨다.
// 비활성 버튼은 title 말풍선도 포커스도 받지 못해서 이유를 글자로 보인다.
interface EstimateProps {
  estimate: EstimateState;
  disabled: boolean;
  blockedReason: string | null;
  noticeId: string | undefined;
  onEstimate: () => void;
}

// 지하철로 이어지지 않는 칸: '—' 와 카카오맵 링크에 '대중교통 추정 보기' 버튼을 더한다. 누른 칸만 카카오 대중교통(버스 포함)으로
// 잰다 — 화면을 열 때마다 부르지 않는다(호출당 쿼터를 쓰고 조회 시각에 따라 달라진다). 상태는 칸마다 두고 시간표를 다시 계산하면 지운다.
function MissingCell({
  from,
  to,
  estimate,
  disabled,
  blockedReason,
  noticeId,
  onEstimate,
}: {
  from?: TimetablePoint;
  to?: TimetablePoint;
} & EstimateProps) {
  const link = from !== undefined && to !== undefined && <KakaoMapLink from={from} to={to} />;
  // 표 안이라 버튼만으로는 어느 칸인지 알기 어렵다 — 스크린 리더에는 칸 이름을 함께 읽어 준다
  const cellName =
    from !== undefined && to !== undefined ? <span className="sr-only">{` (${from.name} → ${to.name})`}</span> : null;

  // 조회가 끝나면 눌렀던 버튼 자리의 결과로 포커스를 옮긴다 — 버튼이 사라지면 포커스가 body 로 떨어져 키보드 사용자는 결과를 듣지 못한다.
  const resultRef = useRef<HTMLParagraphElement>(null);
  const wasLoading = useRef(false);
  useEffect(() => {
    if (estimate.status === "loading") {
      wasLoading.current = true;
      return;
    }
    if (!wasLoading.current) return;
    wasLoading.current = false;
    resultRef.current?.focus();
  }, [estimate.status]);

  return (
    <div className="space-y-0.5" aria-busy={estimate.status === "loading"}>
      <span className="text-muted-foreground" title="지하철로 이어지지 않아요">
        —<span className="sr-only">지하철로 이어지지 않음</span>
      </span>
      {estimate.status === "done" && (
        <>
          <p
            ref={resultRef}
            tabIndex={-1}
            role="status"
            className="flex flex-wrap items-center gap-1 rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {cellName}
            <span className="text-base font-semibold tabular-nums">{estimateValueLabel(estimate)}</span>
            {/* 경로 없음은 카카오가 잰 답이지 공식 추정이 아니라 '추정' 배지를 달지 않는다 */}
            {estimate.minutes !== null && (
              <Badge variant="outline" className="border-dashed text-muted-foreground">
                추정
              </Badge>
            )}
          </p>
          <p className="text-xs text-muted-foreground">{estimateBasisLabel(estimate.queriedAt)}</p>
        </>
      )}
      {estimate.status === "failed" && (
        <>
          <p
            ref={resultRef}
            tabIndex={-1}
            role="alert"
            className="rounded-sm text-xs [overflow-wrap:anywhere] text-destructive focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {cellName}
            {estimateFailureLabel(estimate)}
          </p>
          {/* 429(오늘 한도)·400(입력 오류) 은 다시 눌러도 같은 답이라 '다시 시도'를 숨긴다 */}
          {estimateHasRetry(estimate) && (
            <Button variant="outline" size="xs" onClick={onEstimate} className="cursor-pointer">
              {ESTIMATE_RETRY_LABEL}
              {cellName}
            </Button>
          )}
        </>
      )}
      {(estimate.status === "idle" || estimate.status === "loading") && (
        <p>
          <Button
            variant="outline"
            size="xs"
            onClick={onEstimate}
            disabled={disabled}
            aria-describedby={blockedReason === null ? undefined : noticeId}
            className="cursor-pointer"
          >
            {estimateButtonLabel(estimate)}
            {cellName}
          </Button>
        </p>
      )}
      {link && <p>{link}</p>}
    </div>
  );
}

// 칸 하나: 시간, 경로 요약(접근 → 노선·환승역 → 하차 → 접근)과 합계, 추정 표시, 카카오맵 링크.
function Cell({
  cell,
  from,
  to,
  estimate,
  disabled,
  blockedReason,
  noticeId,
  onEstimate,
}: {
  cell: TimetableCell;
  from?: TimetablePoint;
  to?: TimetablePoint;
} & EstimateProps) {
  const route = routeSummary(cell);
  if (cell.minutes === null) {
    return (
      <MissingCell
        from={from}
        to={to}
        estimate={estimate}
        disabled={disabled || estimate.status === "loading"}
        blockedReason={blockedReason}
        noticeId={noticeId}
        onEstimate={onEstimate}
      />
    );
  }
  const link = from !== undefined && to !== undefined && <KakaoMapLink from={from} to={to} />;
  return (
    <div className={cn("space-y-0.5", cell.estimated && "text-muted-foreground")}>
      <p className="flex flex-wrap items-center gap-1">
        <span className="text-base font-semibold tabular-nums">{cell.minutes}분</span>
        {cell.estimated && (
          <Badge variant="outline" className="border-dashed text-muted-foreground">
            추정
          </Badge>
        )}
      </p>
      {route !== null && <p className="text-xs [overflow-wrap:anywhere]">{route.steps}</p>}
      {route?.summary != null && <p className="text-xs text-muted-foreground">{route.summary}</p>}
      {link && <p>{link}</p>}
    </div>
  );
}

function AggregateCells({ stats }: { stats: Aggregate }) {
  return AGGREGATE_COLUMNS.map((column) => (
    <td key={column.key} className={cn("px-3 py-2 text-right align-top tabular-nums text-muted-foreground", ROW_BORDER)}>
      {formatAggregateMinutes(stats[column.key])}
    </td>
  ));
}

// 행은 핀, 열은 목적지. 행 끝과 표 아래에 최대·평균·합계·차이를 붙인다(연결 없는 칸은 빼고 계산한다).
// '—' 칸에는 추정 상태와 버튼을 붙인다 — estimates 는 시간표 한 장에 대한 칸 상태다. 막힌 버튼은 noticeId(표 위 안내)를 설명으로 가리킨다.
function TimetableTable({
  request,
  timetable,
  estimates,
  noticeId,
  recalculating,
  onEstimate,
}: {
  request: TimetableRequest;
  timetable: Timetable;
  estimates: EstimateStates;
  noticeId: string;
  recalculating: boolean;
  onEstimate: (key: string, pinIndex: number, destinationIndex: number) => void;
}) {
  const columnStats = timetable.destinations.map((_, index) => aggregate(columnCells(timetable, index)));
  return (
    <div className="relative overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
        <caption className="sr-only">핀 × 목적지 시간표 (분)</caption>
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className={cn("px-3 py-2 text-left font-medium", ROW_BORDER, STICKY_FIRST_COLUMN, "bg-background")}>
              핀 \ 목적지
            </th>
            {request.destinations.map((destination, index) => (
              <th key={index} scope="col" className={cn("max-w-48 px-3 py-2 text-left align-top font-medium", ROW_BORDER)}>
                <span className="block text-foreground [overflow-wrap:anywhere]">{destination.name}</span>
                {columnStats[index]?.hasMissing && <span className="block font-normal">{MISSING_NOTE}</span>}
              </th>
            ))}
            {AGGREGATE_COLUMNS.map((column) => (
              <th key={column.key} scope="col" className={cn("px-3 py-2 text-right font-medium", ROW_BORDER)}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {timetable.pins.map((_, pinIndex) => {
            const cells = rowCells(timetable, pinIndex);
            const stats = aggregate(cells);
            return (
              <tr key={pinIndex}>
                <th
                  scope="row"
                  className={cn("max-w-48 px-3 py-2 text-left align-top font-medium", ROW_BORDER, STICKY_FIRST_COLUMN, "bg-background")}
                >
                  <span className="block [overflow-wrap:anywhere]">{request.pins[pinIndex]?.name}</span>
                  {stats.hasMissing && (
                    <span className="block text-xs font-normal text-muted-foreground">{MISSING_NOTE}</span>
                  )}
                </th>
                {cells.map((cell, destinationIndex) => {
                  const key = cellKey(pinIndex, destinationIndex);
                  const reason = blockedReason(estimates, key);
                  return (
                    <td key={destinationIndex} className={cn("max-w-56 px-3 py-2 align-top", ROW_BORDER)}>
                      <Cell
                        cell={cell}
                        from={request.pins[pinIndex]}
                        to={request.destinations[destinationIndex]}
                        estimate={estimates[key] ?? IDLE_ESTIMATE}
                        disabled={recalculating || reason !== null}
                        blockedReason={reason}
                        noticeId={noticeId}
                        onEstimate={() => onEstimate(key, pinIndex, destinationIndex)}
                      />
                    </td>
                  );
                })}
                <AggregateCells stats={stats} />
              </tr>
            );
          })}
        </tbody>
        <tfoot className={FOOTER_BACKGROUND}>
          {AGGREGATE_COLUMNS.map((row, rowIndex) => {
            // 마지막 줄 아래에는 가로줄을 그리지 않는다 — 래퍼의 테두리가 바로 그 아래에 있다.
            const bottom = rowIndex === AGGREGATE_COLUMNS.length - 1 ? "" : ROW_BORDER;
            return (
              <tr key={row.key}>
                <th
                  scope="row"
                  className={cn(
                    "px-3 py-1.5 text-left text-xs font-medium text-muted-foreground",
                    bottom,
                    STICKY_FIRST_COLUMN,
                    FOOTER_BACKGROUND,
                  )}
                >
                  {row.label}
                </th>
                {columnStats.map((stats, index) => (
                  <td key={index} className={cn("px-3 py-1.5 tabular-nums text-muted-foreground", bottom)}>
                    {formatAggregateMinutes(stats[row.key])}
                  </td>
                ))}
                <td colSpan={AGGREGATE_COLUMNS.length} className={bottom} />
              </tr>
            );
          })}
        </tfoot>
      </table>
    </div>
  );
}

// 시간표 결과: 추정 안내, 접근 구간, 표. '—' 칸의 대중교통 추정 상태는 여기 두고, 시간표를 다시 계산하면 이 화면이 새로 마운트돼
// (key 가 바뀐다) 상태도 새로 시작한다. recalculating 동안은 추정 버튼을 막는다 — 그때 누른 값은 새 시간표와 함께 버려지는데
// 카카오 호출은 그대로 쓰인다.
export function TimetableView({
  request,
  timetable,
  recalculating = false,
}: {
  request: TimetableRequest;
  timetable: Timetable;
  recalculating?: boolean;
}) {
  const [estimates, dispatch] = useReducer(estimateReducer, EMPTY_ESTIMATES);
  // 막힌 이유(429·상한)는 표 위 한 줄로 보이고, 막힌 버튼은 이 id 를 설명(aria-describedby)으로 가리킨다.
  const noticeId = useId();
  const notice = blockedNotice(estimates);

  // 누른 칸만 부른다 — 자동 호출은 없다. 버튼이 막힌 칸(429·상한)이나 다시 계산 중에는 화면 단에서도 부르지 않는다.
  const estimateCell = async (key: string, pinIndex: number, destinationIndex: number) => {
    const pin = request.pins[pinIndex];
    const destination = request.destinations[destinationIndex];
    if (pin === undefined || destination === undefined) return;
    if (recalculating || blockedReason(estimates, key) !== null) return;
    dispatch({ type: "start", key });
    try {
      const estimate = await homeApi.estimateCell(pin, destination);
      dispatch({ type: "done", key, minutes: estimate.minutes, queriedAt: estimate.queried_at });
    } catch (err) {
      dispatch({ type: "failed", key, message: failureMessage(err), httpStatus: failureStatus(err) });
    }
  };

  return (
    <section aria-label="시간표" className="space-y-4">
      {hasEstimatedAccess(timetable) && (
        <p role="status" className="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
          일부 칸은 걷는 시간을 직선거리로 추정했거나 환승 시간 기본값을 썼어요.
        </p>
      )}
      <AccessSection request={request} timetable={timetable} />
      {notice !== null && (
        <p id={noticeId} role="status" className="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      <TimetableTable
        request={request}
        timetable={timetable}
        estimates={estimates}
        noticeId={noticeId}
        recalculating={recalculating}
        onEstimate={estimateCell}
      />
    </section>
  );
}
