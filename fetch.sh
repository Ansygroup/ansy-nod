#!/bin/sh
p="$1"; out=$(echo "$p" | tr '/' '_')
curl -sL --max-time 20 "https://raw.githubusercontent.com/Ansygroup/mute/main/$p" -o "$out"
