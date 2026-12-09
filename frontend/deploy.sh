#!/usr/bin/env bash
# scoophub-ui deploy.
#
# 이미지 태그 (롤백용) — backend/deploy.sh 와 같은 규칙:
#   빌드 전 운영 이미지를 `<image>:rollback` 으로 보존, 헬스·스모크 통과 후 새 이미지에 `<image>:<short-sha>`, 커밋 태그는 최근 KEEP 개만 보존.
#   자동 롤백: 헬스체크 또는 스모크 실패 시 즉시 (DB 가 없어 스키마 걱정 없음).
#   즉시 롤백(수동): docker tag scoophub-ui-ui:rollback scoophub-ui-ui:latest && docker compose up -d
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)" # 모듈 디렉터리 기준 상대 경로가 깨지지 않게 먼저 저장
cd "$ROOT/frontend"

IMAGE="scoophub-ui-ui" # compose 프로젝트 scoophub-ui + 서비스 ui → 이미지명
KEEP=5
SHA="$(git rev-parse --short HEAD)"
SMOKE="$ROOT/scripts/deploy/smoke.sh"
if [[ "${DEPLOY_DRY_RUN:-0}" == 1 ]]; then
  echo "dry-run: sha=$SHA image=$IMAGE smoke=$SMOKE (exists: $([[ -x "$SMOKE" ]] && echo yes || echo NO))"
  exit 0
fi

rollback() { # rollback <사유>
  echo "==> FAIL: $1"
  if docker image inspect "$IMAGE:rollback" >/dev/null 2>&1; then
    echo "==> 자동 롤백: $IMAGE:rollback → latest, compose up -d"
    docker tag "$IMAGE:rollback" "$IMAGE:latest" && docker compose up -d
    echo "==> 롤백 완료 — 이전 버전 구동. 원인은 위 FAIL 줄 / docker compose logs --tail=50"
  else
    echo "==> rollback 태그가 없어 자동 롤백 불가 — 수동: docker images $IMAGE 로 직전 버전 확인"
  fi
  exit 1
}

if docker image inspect "$IMAGE:latest" >/dev/null 2>&1; then
  docker tag "$IMAGE:latest" "$IMAGE:rollback"
fi

echo "==> scoophub-ui compose up -d --build ($SHA)"
docker compose up -d --build || { echo "==> FAIL compose"; exit 1; }

# 14일 지난 빌드 캐시 정리 — backend/deploy.sh 와 같은 규칙(실패해도 배포는 계속)
docker builder prune -f --filter until=336h >/dev/null 2>&1 || true

tag_new_image() {
  docker tag "$IMAGE:latest" "$IMAGE:$SHA"
  docker images "$IMAGE" --format '{{.CreatedAt}}\t{{.Tag}}' \
    | awk -F'\t' '$2 ~ /^[0-9a-f]{7,}$/' | sort -r \
    | tail -n +"$((KEEP + 1))" | cut -f2 \
    | while read -r old; do docker rmi "$IMAGE:$old" >/dev/null 2>&1 || true; done
}

HEALTHY=1
for _ in $(seq 1 30); do
  if curl -sf http://127.0.0.1:20020 >/dev/null 2>&1; then HEALTHY=0; break; fi
  sleep 1
done
if (( HEALTHY )); then
  docker compose logs --tail=20
  rollback "헬스체크 실패 (30초)"
fi

"$SMOKE" frontend || rollback "스모크 실패"
tag_new_image
echo "==> Done. $SHA → $IMAGE:$SHA (이전 버전: $IMAGE:rollback)"
