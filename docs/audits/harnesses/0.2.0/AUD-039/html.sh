set -eu
base=dist/custom-builds/aud039-a3aafcc2
for profile in multi-chain dash-community; do
 for tool in key-derivation activity-viewer discovery-scanner psbt-inspector; do
   file="$base/$profile/$tool.html"
   if test -e "$file"; then echo "Already exists $file"; exit 1; fi
   node tooling/build-html-profiles.mjs --profile "$profile" --tool "$tool" --output "$file"
   sha256sum "$file"
 done
done
