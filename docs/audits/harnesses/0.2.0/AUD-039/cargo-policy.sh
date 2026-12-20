set -u
rc=0
for f in $(git ls-files '*Cargo.lock'); do
  echo "Lock $f"
  cargo deny --frozen --manifest-path "${f%lock}toml" check --hide-inclusion-graph advisories bans sources
  r=$?
  echo "Status $r"
  if [ "$r" != 0 ]; then rc=1; fi
done
exit "$rc"
