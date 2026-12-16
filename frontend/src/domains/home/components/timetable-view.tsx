import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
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

// 칸 하나: 시간, 경로 요약(접근 → 노선·환승역 → 하차 → 접근)과 합계, 추정 표시, 카카오맵 링크.
function Cell({ cell, from, to }: { cell: TimetableCell; from?: TimetablePoint; to?: TimetablePoint }) {
  const route = routeSummary(cell);
  const link = from !== undefined && to !== undefined && <KakaoMapLink from={from} to={to} />;
  if (cell.minutes === null) {
    return (
      <div className="space-y-0.5">
        <span className="text-muted-foreground" title="지하철로 이어지지 않아요">
          —<span className="sr-only">지하철로 이어지지 않음</span>
        </span>
        {link && <p>{link}</p>}
      </div>
    );
  }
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
    <td key={column.key} className="px-3 py-2 text-right align-top tabular-nums text-muted-foreground">
      {formatAggregateMinutes(stats[column.key])}
    </td>
  ));
}

// 행은 핀, 열은 목적지. 행 끝과 표 아래에 최대·평균·합계·차이를 붙인다(연결 없는 칸은 빼고 계산한다).
function TimetableTable({ request, timetable }: { request: TimetableRequest; timetable: Timetable }) {
  const columnStats = timetable.destinations.map((_, index) => aggregate(columnCells(timetable, index)));
  return (
    <div className="relative overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-max border-collapse text-sm">
        <caption className="sr-only">핀 × 목적지 시간표 (분)</caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="px-3 py-2 text-left font-medium">
              핀 \ 목적지
            </th>
            {request.destinations.map((destination, index) => (
              <th key={index} scope="col" className="max-w-48 px-3 py-2 text-left align-top font-medium">
                <span className="block text-foreground [overflow-wrap:anywhere]">{destination.name}</span>
                {columnStats[index]?.hasMissing && <span className="block font-normal">{MISSING_NOTE}</span>}
              </th>
            ))}
            {AGGREGATE_COLUMNS.map((column) => (
              <th key={column.key} scope="col" className="px-3 py-2 text-right font-medium">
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
              <tr key={pinIndex} className="border-b border-border">
                <th scope="row" className="max-w-48 px-3 py-2 text-left align-top font-medium">
                  <span className="block [overflow-wrap:anywhere]">{request.pins[pinIndex]?.name}</span>
                  {stats.hasMissing && (
                    <span className="block text-xs font-normal text-muted-foreground">{MISSING_NOTE}</span>
                  )}
                </th>
                {cells.map((cell, destinationIndex) => (
                  <td key={destinationIndex} className="max-w-56 px-3 py-2 align-top">
                    <Cell
                      cell={cell}
                      from={request.pins[pinIndex]}
                      to={request.destinations[destinationIndex]}
                    />
                  </td>
                ))}
                <AggregateCells stats={stats} />
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-muted/40">
          {AGGREGATE_COLUMNS.map((row) => (
            <tr key={row.key} className="border-b border-border last:border-b-0">
              <th scope="row" className="px-3 py-1.5 text-left text-xs font-medium text-muted-foreground">
                {row.label}
              </th>
              {columnStats.map((stats, index) => (
                <td key={index} className="px-3 py-1.5 tabular-nums text-muted-foreground">
                  {formatAggregateMinutes(stats[row.key])}
                </td>
              ))}
              <td colSpan={AGGREGATE_COLUMNS.length} />
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
  );
}

// 시간표 결과: 추정 안내, 접근 구간, 표.
export function TimetableView({ request, timetable }: { request: TimetableRequest; timetable: Timetable }) {
  return (
    <section aria-label="시간표" className="space-y-4">
      {hasEstimatedAccess(timetable) && (
        <p role="status" className="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
          일부 칸은 걷는 시간을 카카오 길찾기 대신 직선거리로 추정했어요.
        </p>
      )}
      <AccessSection request={request} timetable={timetable} />
      <TimetableTable request={request} timetable={timetable} />
      <p className="text-xs text-muted-foreground">
        시간에는 역 안 이동(승강장 2분씩)과 열차 대기(배차 간격의 절반)를 넣어서 카카오맵보다 몇 분 길게 나와요.
      </p>
    </section>
  );
}
