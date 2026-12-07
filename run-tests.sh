#!/usr/bin/env bash
set -uo pipefail

# Jedno miejsce do odpalania wszystkich testów CloudCore.
# Użycie:
#   ./run-tests.sh                 # wszystkie zestawy (account, core, collector, e2e)
#   ./run-tests.sh account core    # tylko wybrane zestawy

COMPOSE_FILE="docker-compose.test.yml"
PROJECT_NAME="cloudcore-test"
COMPOSE=(docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE")

if [ $# -eq 0 ]; then
  SUITES=(account core collector e2e)
else
  SUITES=("$@")
fi

# Weryfikacja argumentów zanim odpalimy Dockera
for suite in "${SUITES[@]}"; do
  case "$suite" in
    account|core|collector|e2e) ;;
    *)
      echo "Nieznany zestaw testów: '$suite'"
      echo "Dostępne zestawy: account, core, collector, e2e"
      exit 2
      ;;
  esac
done

cleanup() {
  echo ""
  echo "==> Sprzątanie testowych kontenerów..."
  "${COMPOSE[@]}" --profile test down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

FAILED=()
PASSED=()

run_suite() {
  local name="$1"
  local service="${name}-test"

  echo ""
  echo "--- TESTY: ${name} (${service}) ---"

  if "${COMPOSE[@]}" run --rm --build "$service"; then
    PASSED+=("$name")
  else
    FAILED+=("$name")
  fi
}

for suite in "${SUITES[@]}"; do
  run_suite "$suite"
done

echo ""
echo "--- PODSUMOWANIE ---"
for s in ${PASSED[@]+"${PASSED[@]}"}; do
  echo "  [PASS] $s"
done
for s in ${FAILED[@]+"${FAILED[@]}"}; do
  echo "  [FAIL] $s"
done
echo "--------------------"

if [ "${#FAILED[@]}" -gt 0 ]; then
  exit 1
fi
