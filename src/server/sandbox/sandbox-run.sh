#!/bin/bash
# Runs one command inside an isolated workspace sandbox.
# Design: the agent's files live in a workspace directory on the user's disk
# (they survive restarts); the rest of the system is read-only; there is no
# network and no visibility of other processes. Tools come from a pinned
# tool root, never installed ad hoc at runtime.
# Usage: sandbox-run.sh WORKSPACE_DIR [TOOL_ROOT] -- command [args...]
set -eu
workspace=$1
shift
tool_root=
if [ "${1:-}" != "--" ]; then tool_root=$1; shift; fi
[ "${1:-}" = "--" ] && shift
[ "$#" -ge 1 ] || { echo "no command given" >&2; exit 2; }
mkdir -p "$workspace"
opts=(
  --ro-bind /usr /usr
  --ro-bind /lib /lib
  --ro-bind /lib64 /lib64
  --ro-bind /bin /bin
  --ro-bind /etc/ssl /etc/ssl
  --bind "$workspace" /workspace
  --tmpfs /tmp
  --proc /proc
  --dev /dev
  --unshare-all
  --die-with-parent
  --chdir /workspace
)
path="/usr/bin:/bin"
if [ -n "$tool_root" ]; then
  opts+=(--ro-bind "$tool_root" /opt/tools)
  path="/opt/tools/bin:$path"
fi
exec env "PATH=$path" bwrap "${opts[@]}" -- "$@"
