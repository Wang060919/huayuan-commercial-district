#!/usr/bin/env zsh
# Build a separate copy unless an explicit destination is supplied.
emulate -L zsh
set -euo pipefail
export SITE="${1:-$(mktemp -d -t twinflow-s03.XXXXXXXX)}"
SITE="${SITE:A}"
cd -- "${0:A:h:h}"
export S03_OUT="$SITE/模型"
export GLB="$S03_OUT/正弘B1暖食店.glb"
export S03_DENSITY="${S03_DENSITY:-1}"
export SAMPLES="${SAMPLES:-1024}"
export PROBE_SAMPLES="${PROBE_SAMPLES:-384}"
export PYTHONDONTWRITEBYTECODE=1
if [[ -z ${BLENDER:-} ]]; then
  BLENDER="$HOME/.local/opt/blender-5.3.1-linux-x64/blender"
  [[ -x "$BLENDER" ]] || BLENDER=blender
fi
command -v "$BLENDER" >/dev/null || { print -u2 '请用 BLENDER 指定 Blender 可执行文件。'; exit 1; }
print -r -- "输出目录  $SITE"
mkdir -p -- "$S03_OUT"
cache=$(mktemp -d -t s03-lighting.XXXXXXXX)
trap 'rm -rf -- "$cache"' EXIT
export ARTCACHE="$cache" BAKE="$cache/lighting.npz" PROBES="$cache/probes.npz"
node --input-type=commonjs <<'JS'
const sharp = require('../漫游源码/node_modules/sharp')
Promise.all(['mural', 'menu'].map(id =>
  sharp('blender/art/' + id + '.png')
    .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
    .toFile(process.env.ARTCACHE + '/' + id + '.jpg')
)).catch(err => { console.error(err); process.exitCode = 1 })
JS
common=(-b --factory-startup --disable-autoexec)
"$BLENDER" "${common[@]}" --python-exit-code 1 -P blender/build.py
for phase in bake irradiance export; do
  "$BLENDER" "${common[@]}" "$S03_OUT/正弘B1暖食店.blend" --python-exit-code 1 -P "blender/$phase.py"
done
CITY=1 node web/build.mjs
QA_DIR='' node --test tests/model.mjs
print -r -- "重建完成  $SITE"
