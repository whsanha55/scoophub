#!/usr/bin/env bash
# 모노레포 진입점. backend → frontend 순으로 하위 디렉터리의 deploy.sh 에 위임.
# 마지막 성공 배포(.deployed-<dir> 의 커밋) 이후 그 폴더가 바뀐 쪽만 배포한다. 전부 다시: FORCE=1 ./deploy.sh
set -uo pipefail
cd "$(dirname "$0")"

changed() { # 기록이 없거나 커밋을 못 찾으면 바뀐 것으로 본다
  [[ "${FORCE:-0}" != 1 && -f ".deployed-$1" ]] && git diff --quiet "$(cat ".deployed-$1")" HEAD -- "$1" scripts/deploy 2>/dev/null && return 1
  return 0
}
deploy() {
  if changed "$1"; then bash "$1/deploy.sh" && git rev-parse HEAD > ".deployed-$1"
  else echo "==> $1: 마지막 배포($(cut -c1-7 ".deployed-$1")) 이후 변경 없음 — 건너뜀"; fi
}
deploy backend && deploy frontend
