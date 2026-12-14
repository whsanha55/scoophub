// 요청 번호로 응답 순서를 가른다. 요청을 시작할 때 next() 로 번호를 받고, 응답이 왔을 때 isCurrent(번호) 가
// 참일 때만 상태에 넣는다 — 먼저 보낸 요청의 응답이 늦게 도착해 새 값을 덮어쓰지 않게 한다.
export class RequestSequence {
  private current = 0;

  next(): number {
    this.current += 1;
    return this.current;
  }

  isCurrent(request: number): boolean {
    return request === this.current;
  }
}
