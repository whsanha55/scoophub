#!/usr/bin/env bash
# scoophub-ui deploy.
#
# 이미지 태그 (롤백용) — backend/deploy.sh 와 같은 규칙:
#   빌드 전 운영 이미지를 `<image>:rollback` 으로 보존, 헬스 통과 후 새 이미지에 `<image>:<short-sha>`, 커밋 태그는 최근 KEEP 개만 보존.
#   즉시 롤백: docker tag scoophub-ui-ui:rollback scoophub-ui-ui:latest && docker compose up -d
set -uo pipefail
cd "$(dirname "$0")"

IMAGE="scoophub-ui-ui" # compose 프로젝트 scoophub-ui + 서비스 ui → 이미지명
KEEP=5
SHA="$(git rev-parse --short HEAD)"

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

for _ in $(seq 1 30); do
  curl -sf http://127.0.0.1:20020 >/dev/null 2>&1 \
    && { tag_new_image; echo "==> Done. $SHA → $IMAGE:$SHA (이전 버전: $IMAGE:rollback)"; exit 0; }
  sleep 1
done
echo "==> FAIL health"
echo "==> 롤백: docker tag $IMAGE:rollback $IMAGE:latest && docker compose up -d"
docker compose logs --tail=20
exit 1
