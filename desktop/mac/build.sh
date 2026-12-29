#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
output="${1:-$here/build}/Velvet Ox.app"
mkdir -p "$output/Contents/MacOS" "$output/Contents/Resources"
swiftc "$here/main.swift" -framework Cocoa -framework Carbon -o "$output/Contents/MacOS/VelvetOx"
cp "$here/Info.plist" "$output/Contents/Info.plist"
echo "$output"
