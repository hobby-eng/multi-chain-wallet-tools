#!/usr/bin/env bash
# Scratch script of the AUD-038 continuation: the canonical Docker checks, with the arguments that
# tooling/build-reproducible.mjs passes to docker build, plus --no-cache for the uncached run.
# It replaces no committed file and writes its export only under tmp/aud038.
set -u
HEAD_SHA="$1"
ROOT=/home/user/Documents/bip_tools/multi-chain-wallet-tools
OUT=/home/user/Documents/bip_tools/tmp/aud038/canonical-wasm-export
cd "$ROOT" || exit 1
rm -rf "$OUT"
mkdir -p "$OUT"

echo "== 1. uncached build of the target chain up to 'built' (its verify step is expected to stop it)"
docker build --no-cache --load --platform linux/amd64 --file Dockerfile.reproducible \
  --build-arg SOURCE_COMMIT="$HEAD_SHA" --build-arg SOURCE_DIRTY=true --target built \
  --tag wallet-tools-aud038-built .
BUILT_EXIT=$?
echo "BUILT_EXIT=$BUILT_EXIT"

echo "== 2. WASM stage; its layers were built fresh by step 1"
docker build --load --platform linux/amd64 --file Dockerfile.reproducible \
  --build-arg SOURCE_COMMIT="$HEAD_SHA" --build-arg SOURCE_DIRTY=true --target wasm-artifacts \
  --tag wallet-tools-aud038-wasm .
WASM_EXIT=$?
echo "WASM_EXIT=$WASM_EXIT"

if [ "$WASM_EXIT" -eq 0 ]; then
  echo "== 3. copy the container's generated WASM out (to tmp, never into the tree)"
  CID=$(docker create wallet-tools-aud038-wasm /bin/true)
  docker cp "$CID:/generated/." "$OUT"
  CP_EXIT=$?
  docker rm "$CID" >/dev/null 2>&1
  echo "CP_EXIT=$CP_EXIT"
  find "$OUT" -type f | sort | xargs sha256sum
  [ "$CP_EXIT" -eq 0 ] || exit "$CP_EXIT"
fi

[ "$BUILT_EXIT" -eq 0 ] || exit "$BUILT_EXIT"
exit "$WASM_EXIT"
