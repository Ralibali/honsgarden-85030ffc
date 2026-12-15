#!/usr/bin/env bash
# Retry only the observed Maven Central rate limit, not compiler or verifier failures.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../android"

build_log=../android-build.log
attempt_log=$(mktemp)
trap 'rm -f "$attempt_log"' EXIT
: > "$build_log"

max_attempts=3
for (( attempt=1; attempt<=max_attempts; attempt++ )); do
  printf '\n=== Gradle attempt %d/%d ===\n' "$attempt" "$max_attempts" | tee -a "$build_log"
  : > "$attempt_log"
  # Never let an APK left over from a failed attempt satisfy the next check.
  rm -f app/build/outputs/apk/debug/app-debug.apk
  if ./gradlew :app:assembleDebug --no-daemon --max-workers=2 --no-build-cache --console=plain 2>&1 | tee -a "$build_log" "$attempt_log"; then
    exit 0
  else
    statuses=("${PIPESTATUS[@]}")
  fi
  # Logging failures are not rate limits and must fail closed.
  if (( statuses[1] != 0 )); then
    exit "${statuses[1]}"
  fi
  gradle_status=${statuses[0]}

  # Match only this attempt, the exact Maven Central host, and Gradle's HTTP 429 error.
  if (( attempt == max_attempts )) || ! grep -Eq "Could not (GET|HEAD) 'https://repo\.maven\.apache\.org/maven2/[^']+'\. Received status code 429 from server" "$attempt_log"; then
    exit "$gradle_status"
  fi
  # 30–39s then 60–69s, so concurrent CI jobs do not retry in lockstep.
  delay=$(( 30 * attempt + RANDOM % 10 ))
  printf 'Maven Central HTTP 429; retrying in %ds\n' "$delay" | tee -a "$build_log"
  sleep "$delay"
done
