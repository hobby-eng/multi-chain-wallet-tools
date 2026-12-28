# Release checklist

[Verification commands](VERIFICATION.md) · [Release workflow](../.github/workflows/release.yml) · [Release notes](releases/)

This repository builds both editions. Its release workflow publishes Multi-Chain. The
[Dash distribution](https://github.com/hobby-eng/dash-wallet-tools) publishes Dash Community
separately from the same stable tag.

## 1. Prepare the release commit

- [ ] Set `version` and `releaseDate` in the root `package.json`. For `v0.2.0-rc.1`, for example,
      keep `version` at `0.2.0` and set `"releaseCandidate": 1`. Omit `releaseCandidate` for a stable
      release. This pins **More** links to the exact tag in both local and container builds.
- [ ] Create `docs/releases/v<version>.md` and `docs/releases/v<version>-dash-community.md` before
      running metadata sync. Candidates use the same notes as the base version. Keep the title and
      the sentence containing `carry version` that the sync updates.
- [ ] Move relevant [changelog](CHANGELOG.md) and [draft](releases/unreleased.md) entries into the
      notes. Include removals and check both editions.
- [ ] Run `pnpm metadata:sync`. Review manifests, lockfiles, notices and the updated release notes.
- [ ] Confirm that MnemoCode and MHFE come from published releases. Replace any `unreleased`
      intake with the published files and their verified pins.
- [ ] Run `pnpm check`, `pnpm format:check`, `pnpm check:licenses` and `pnpm verify:provenance`.
      Resolve failures and record any upstream that could not be reached.

<details>
<summary>When a dependency or workflow changes</summary>

| Change                  | Action                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rust lockfile           | Regenerate linked notices with `pnpm licenses:linked`.                                                                                           |
| Production npm packages | Run `node tooling/javascript-licenses.mjs`.                                                                                                      |
| Dash WASM SDK           | Run `node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>` with the reviewed crate sources.                                               |
| Local WASM inputs       | Regenerate with `./tooling/build-reproducible.sh --wasm`. Commit generated files, lockfiles and `tooling/wasm-canonical-manifest.json` together. |
| Canonical container     | Review the Dockerfile and update its digest in `tooling/reproducible-container.mjs`.                                                             |

Review any changed action or script before updating
[workflow pins](../tooling/workflow-grant-scripts.json). Change local scripts together with their
pins. For a coordinated Dash change, accept both reviewed pins here, update the Dash documentation
sync and then the Dash release workflow. Retire the old pins and check both repositories with
`node tooling/verify-workflow-grants.mjs . ../dash-wallet-tools` before tagging.

</details>

## 2. Test the exact commit

- [ ] From a clean checkout run `./tooling/build-reproducible.sh`. Every generated Dash Orchard,
      Codex32, Gordian Envelope, and Zcash Orchard WASM/glue file
      must match the committed bytes. Check the integrity manifest and the two builds of each edition.
- [ ] Run [browser acceptance](BROWSER_ACCEPTANCE.md) on the eight new HTML files.
- [ ] Record [live provider checks](VERIFICATION.md#live-provider-checks) separately. Resolve
      failures or incomplete runs before release.
- [ ] Push the commit to a draft branch. Run the release workflow manually there. This rehearsal
      publishes nothing. Check the fuzz jobs and all five Derivation Tool Desktop targets, including both
      Linux architectures, Windows x86-64 and both Mac architectures.
- [ ] Confirm the working tree is clean and `HEAD` still matches the successful run.

## 3. Sign and publish

Choose `v<version>` for a stable release or `v<version>-rc.<N>` for a candidate. Set `TAG` to the
chosen name. Create a signed annotated tag and inspect it before publishing.

```sh
TZ=UTC git tag -s "$TAG" -m "$TAG"
git verify-tag "$TAG"
git cat-file -p "$TAG"
git for-each-ref --format='%(taggerdate:iso)' "refs/tags/$TAG"
```

Confirm the target commit, signature and `+0000` offset. Push only that tag with
`git push origin "refs/tags/$TAG"`. Follow the tag workflow through publication.

## 4. Verify the published files

- [ ] Check the notes, four HTML pages, five Desktop files, `verification-record.json`, licenses,
      notices and one flat `SHA256SUMS`. [Verify the attestations and hashes](GETTING_STARTED.md#verify-the-download).
- [ ] Rebuild locally. Compare `dist/multi-chain-edition/release/SHA256SUMS` with the published
      manifest. The default local bundle omits the Desktop executables. Only their lines should differ.
- [ ] For stable versions, check the
      [Dash release run](https://github.com/hobby-eng/dash-wallet-tools/actions/workflows/release.yml)
      and verify its assets separately. The scheduler checks every 15 minutes. A failed or timed-out
      release can block newer ones. To resume, run it manually with `source_ref` and `release_tag`
      both set to the oldest missing stable tag.

> [!IMPORTANT]
> Never move a published tag or replace its files. If verification fails, mark the release as
> unusable in its notes, fix the cause and publish a new version.

<details>
<summary>Optional detached OpenPGP approval</summary>

`pnpm release:sign -- --tag "$TAG" YOUR_GPG_KEY_ID` compares the downloaded manifest with the
local bundle and signs the published bytes. Upload
`dist/multi-chain-edition/signature/SHA256SUMS.asc`
separately. Keep the signing key outside the repository, CI, browser storage and release files.

</details>

## Dash distribution documentation

Edit the [source templates](distributions/dash-community/) here. The hourly or manual documentation
sync renders the Markdown and licenses and records the source commit and document hashes in
`documentation-source.json`. Check those hashes after sync.
