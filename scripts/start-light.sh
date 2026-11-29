#!/usr/bin/env bash
# Start Nod with the idle browser-container stopper in the background.
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd)
bash "$D/browser-idle.sh" &
trap "kill 0" EXIT
exec pnpm start
