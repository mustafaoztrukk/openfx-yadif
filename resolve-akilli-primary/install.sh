#!/bin/bash
# Akilli Primary scriptlerini DaVinci Resolve'un Scripts klasorune kopyalar.
# Kullanim:  bash install.sh
set -e
here="$(cd "$(dirname "$0")" && pwd)"
case "$(uname)" in
  Darwin) dest="$HOME/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts/Utility" ;;
  *)      dest="$HOME/.local/share/DaVinciResolve/Fusion/Scripts/Utility" ;;
esac
mkdir -p "$dest"
cp "$here"/scripts/*.lua "$here"/scripts/akilli_primary.core "$dest"/
echo "Kuruldu: $dest"
echo "Resolve'da: Workspace > Scripts > Akilli Primary - ..."
