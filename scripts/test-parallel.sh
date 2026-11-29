#!/usr/bin/env bash
# Run all tests/*.test.sh in parallel (JOBS, default = CPU count).
D=$(cd "$(dirname "$0")/.." && pwd)
ls "$D"/tests/*.test.sh | xargs -P "${JOBS:-$(nproc)}" -I{} bash -c 'bash {} >/dev/null 2>&1 && echo "PASS {}" || echo "FAIL {}"' | sort | tee /tmp/par.out
! grep -q FAIL /tmp/par.out
