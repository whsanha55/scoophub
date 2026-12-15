#!/usr/bin/env bash
# scoophub backend (Kotlin) deploy.
# legacy 와 달리 flyway 컨테이너 없음 — 앱이 기동 시 migrate 한다.
#
# 이미지 태그 (롤백용):
#   - 빌드 전, 현재 운영 이미지 `<image>:latest` 를 `<image>:rollback` 으로 복사한다 (이번 배포가 실패해도 직전 버전이 남는다).
#   - 헬스체크 통과 후에만 새 이미지에 `<image>:<short-sha>` 를 찍는다 (실패한 빌드는 커밋 태그를 받지 않는다).
#   - 커밋 태그는 최근 KEEP 개만 보존한다.
#   자동 롤백      : 헬스체크 실패 → 즉시, 스모크 실패 → 스키마 변경이 없을 때만 (변경이 있으면 이전 이미지가 새 스키마와 안 맞을 수 있어 사람이 판단).
#   즉시 롤백(수동): docker tag scoophub-app:rollback scoophub-app:latest && docker compose up -d
#   버전 선택 롤백  : docker images scoophub-app  →  docker tag scoophub-app:<sha> scoophub-app:latest && docker compose up -d
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)" # 모듈 디렉터리 기준 상대 경로가 깨지지 않게 먼저 저장
cd "$ROOT/backend"

IMAGE="scoophub-app" # compose 프로젝트 scoophub + 서비스 app → 이미지명
KEEP=5
SHA="$(git rev-parse --short HEAD)"
SMOKE="$ROOT/scripts/deploy/smoke.sh"
if [[ "${DEPLOY_DRY_RUN:-0}" == 1 ]]; then
  echo "dry-run: sha=$SHA image=$IMAGE smoke=$SMOKE (exists: $([[ -x "$SMOKE" ]] && echo yes || echo NO))"
  exit 0
fi

rollback() { # rollback <사유> — 스키마가 바뀐 배포면 이전 이미지가 새 스키마와 안 맞을 수 있어 자동 롤백하지 않는다
  echo "==> FAIL: $1"
  FLY_AFTER="$(flyway_version)"
  if [ "$FLY_BEFORE" != "$FLY_AFTER" ]; then
    echo "==> 스키마 변경이 포함된 배포(flyway $FLY_BEFORE → $FLY_AFTER)라 자동 롤백 생략 — 이전 이미지가 새 스키마와 안 맞을 수 있다."
    echo "==> 수동 판단 후: docker tag $IMAGE:rollback $IMAGE:latest && docker compose up -d"
    exit 1
  fi
  if docker image inspect "$IMAGE:rollback" >/dev/null 2>&1; then
    echo "==> 자동 롤백: $IMAGE:rollback → latest, compose up -d"
    docker tag "$IMAGE:rollback" "$IMAGE:latest" && docker compose up -d
    echo "==> 롤백 완료 — 이전 버전 구동. 원인은 위 FAIL 줄 / docker compose logs --tail=100"
  else
    echo "==> rollback 태그가 없어 자동 롤백 불가 — 수동: docker images $IMAGE 로 직전 버전 확인"
  fi
  exit 1
}
flyway_version() { docker exec infra-postgres-1 psql -U jjong -d scoophub -Atc "SELECT max(version::numeric) FROM flyway_schema_history WHERE success" 2>/dev/null || echo "?"; }

if docker image inspect "$IMAGE:latest" >/dev/null 2>&1; then
  docker tag "$IMAGE:latest" "$IMAGE:rollback"
fi
FLY_BEFORE="$(flyway_version)"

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

HEALTHY=1
for _ in $(seq 1 60); do
  # Tomcat 기동 후 ApplicationRunner(스케줄러 등록)에서 죽을 수 있어 10초 뒤 재확인
  if curl -sf http://127.0.0.1:20010/docs >/dev/null 2>&1 && sleep 10 \
     && curl -sf http://127.0.0.1:20010/docs >/dev/null 2>&1; then
    HEALTHY=0; break
  fi
  sleep 1
done
if (( HEALTHY )); then
  docker compose logs --tail=20
  rollback "헬스체크 실패 (60초 + 10초 재확인)"
fi

# 배포 후 스모크 — 대표 API 가 실제로 응답하는지. 실패 시 스키마 변경 여부로 롤백을 판단한다(rollback).
if ! "$SMOKE" backend; then
  rollback "스모크 실패"
fi
tag_new_image
echo "==> Done. $SHA → $IMAGE:$SHA (이전 버전: $IMAGE:rollback)"
