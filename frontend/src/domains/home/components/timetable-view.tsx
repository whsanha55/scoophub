import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { accessMethodLabel, formatAggregateMinutes, formatDistance, transfersLabel } from "../lib/format";
import { aggregate, columnCells, hasEstimatedAccess, rowCells } from "../lib/timetable";
import type { Aggregate } from "../lib/timetable";
import type { Access, PinTimes, Timetable, TimetableCell, TimetablePoint, TimetableRequest } from "../types";

const AGGREGATE_COLUMNS = [
  { key: "max", label: "최대" },
  { key: "avg", label: "평균" },
  { key: "sum", label: "합계" },
  { key: "diff", label: "차이" },
] as const;

const MISSING_NOTE = "연결 없는 칸 있음";

function AccessLine({ point, access }: { point: TimetablePoint; access: Access }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 text-sm">
      <span className="font-medium [overflow-wrap:anywhere]">{point.name}</span>
      <span className="text-muted-foreground">
        {access.station.name} · 직선 {formatDistance(access.station.distance_m)} · {accessMethodLabel(access.method)}{" "}
        {access.minutes}분
      </span>
      {access.method === "ESTIMATE" && (
        <Badge variant="outline" className="border-dashed text-muted-foreground">
          추정
        </Badge>
      )}
    </li>
  );
}

// 접근 구간: 점마다 가장 가까운 역, 직선거리, 접근 방법과 시간.
function AccessSection({ request, timetable }: { request: TimetableRequest; timetable: Timetable }) {
  return (
    <section aria-label="접근 구간" className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1">
        <h3 className="text-sm font-medium">핀 → 가까운 역</h3>
        <ul className="space-y-1">
          {timetable.pins.map((pin, index) => {
            const point = request.pins[index];
            return point === undefined ? null : <AccessLine key={index} point={point} access={pin.access} />;
          })}
        </ul>
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-medium">목적지 → 가까운 역</h3>
        <ul className="space-y-1">
          {timetable.destinations.map((destination, index) => {
            const point = request.destinations[index];
            return point === undefined ? null : <AccessLine key={index} point={point} access={destination.access} />;
          })}
        </ul>
      </div>
    </section>
  );
}

interface CellProps {
  cell: TimetableCell;
  pin: PinTimes;
  arrivalStation: string;
}

// 칸 하나: 시간, 출발역 → 도착역, 환승, 추정 표시, 더 빠를 수 있는 참고용 역. 참고용 역은 기본 값을 바꾸지 않는다.
function Cell({ cell, pin, arrivalStation }: CellProps) {
  if (cell.minutes === null) {
    return (
      <span className="text-muted-foreground" title="지하철로 이어지지 않아요">
        —<span className="sr-only">지하철로 이어지지 않음</span>
      </span>
    );
  }
  const faster = cell.alternatives.flatMap((alternative) => {
    if (!alternative.faster) return [];
    const station = pin.alternatives.find((candidate) => candidate.id === alternative.station_id);
    return station === undefined ? [] : [{ name: station.name, minutes: alternative.minutes }];
  });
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
      <p className="text-xs [overflow-wrap:anywhere]">
        {pin.access.station.name} → {arrivalStation}
      </p>
      {transfersLabel(cell.transfers) !== "" && <p className="text-xs">{transfersLabel(cell.transfers)}</p>}
      {faster.map((station) => (
        <p key={station.name} className="text-xs text-primary [overflow-wrap:anywhere]">
          이 역이 더 빠를 수 있음: {station.name} {station.minutes}분
        </p>
      ))}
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
    <div className="overflow-x-auto rounded-xl border border-border">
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
          {timetable.pins.map((pin, pinIndex) => {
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
                      pin={pin}
                      arrivalStation={timetable.destinations[destinationIndex]?.access.station.name ?? ""}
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
          일부 칸은 카카오 길찾기 대신 직선거리로 추정했어요.
        </p>
      )}
      <AccessSection request={request} timetable={timetable} />
      <TimetableTable request={request} timetable={timetable} />
    </section>
  );
}
