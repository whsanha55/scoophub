#!/usr/bin/env bash
# scoophub backend (Kotlin) deploy.
# legacy 와 달리 flyway 컨테이너 없음 — 앱이 기동 시 migrate 한다.
#
# 이미지 태그 (롤백용):
#   - 빌드 전, 현재 운영 이미지 `<image>:latest` 를 `<image>:rollback` 으로 복사한다 (이번 배포가 실패해도 직전 버전이 남는다).
#   - 헬스체크 통과 후에만 새 이미지에 `<image>:<short-sha>` 를 찍는다 (실패한 빌드는 커밋 태그를 받지 않는다).
#   - 커밋 태그는 최근 KEEP 개만 보존한다.
#   즉시 롤백       : docker tag scoophub-app:rollback scoophub-app:latest && docker compose up -d
#   버전 선택 롤백  : docker images scoophub-app  →  docker tag scoophub-app:<sha> scoophub-app:latest && docker compose up -d
set -uo pipefail
cd "$(dirname "$0")"

IMAGE="scoophub-app" # compose 프로젝트 scoophub + 서비스 app → 이미지명
KEEP=5
SHA="$(git rev-parse --short HEAD)"

if docker image inspect "$IMAGE:latest" >/dev/null 2>&1; then
  docker tag "$IMAGE:latest" "$IMAGE:rollback"
fi

echo "==> scoophub backend compose up -d --build ($SHA)"
docker compose up -d --build --remove-orphans || { echo "==> FAIL compose"; exit 1; }

# 14일 지난 빌드 캐시 정리 — 운영 빌드는 이 스크립트가 유일한 경로라 여기서 정리한다
# (2026-12 에 71GB 까지 쌓인 적 있음 — 40GB 회수). 실패해도 배포는 계속.
docker builder prune -f --filter until=336h >/dev/null 2>&1 || true

tag_new_image() {
  docker tag "$IMAGE:latest" "$IMAGE:$SHA"
  # 오래된 커밋 태그 정리 — sha 형식 태그를 최근 KEEP개(이번 SHA 포함)만 남긴다.
  # 태그가 다른 태그와 같은 이미지를 가리키면 untage만 되므로 운영 이미지에는 영향 없음.
  docker images "$IMAGE" --format '{{.CreatedAt}}\t{{.Tag}}' \
    | awk -F'\t' '$2 ~ /^[0-9a-f]{7,}$/' | sort -r \
    | tail -n +"$((KEEP + 1))" | cut -f2 \
    | while read -r old; do docker rmi "$IMAGE:$old" >/dev/null 2>&1 || true; done
}

for _ in $(seq 1 60); do
  # Tomcat 기동 후 ApplicationRunner(스케줄러 등록)에서 죽을 수 있어 10초 뒤 재확인
  curl -sf http://127.0.0.1:20010/docs >/dev/null 2>&1 && sleep 10 \
    && curl -sf http://127.0.0.1:20010/docs >/dev/null 2>&1 \
    && { tag_new_image; echo "==> Done. $SHA → $IMAGE:$SHA (이전 버전: $IMAGE:rollback)"; exit 0; }
  sleep 1
done
echo "==> FAIL health"
echo "==> 롤백: docker tag $IMAGE:rollback $IMAGE:latest && docker compose up -d"
docker compose logs --tail=20
exit 1
