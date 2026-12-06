# MnemoCode source

The Deriver's `mnemocode` and `mnemocode-cards` build features and the candidate-list import of the Discovery Scanner contain no implementation of MnemoCode's rules. They run MnemoCode's own WebAssembly, built from [hobby-eng/mnemocode](https://github.com/hobby-eng/mnemocode) (the Rust version) and vendored byte for byte in `packages/recovery-mnemocode-wasm/`. The pages stay TypeScript; MnemoCode is their backend.

## One file for each page

MnemoCode builds one WebAssembly file for each page (its ADR 0007, from its `wasm-profiles.json`), so that a page embeds only the modules it uses:

| Profile                         | Used by                                | Holds                                                                                                                         |
| ------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `multi-chain/key-derivation`    | The Multi-Chain Deriver                | Every module (phrase, wallet, QR, candidates, SSKR, recovery, cards, embroidery, files), the 13 card designs and the 12 coins |
| `dash-community/key-derivation` | The Dash Community Deriver             | Every module, the 13 card designs and Dash only                                                                               |
| `multi-chain/discovery-scanner` | The Discovery Scanner of both editions | Candidate lists only, with no coin                                                                                            |

Each profile folder holds `mnemocode.wasm`, the wasm-bindgen glue `mnemocode.js`, its types `mnemocode.d.ts` and `modules.json` (the version, modules, units and file hashes). `tooling/mnemocode-wasm-plugin.mjs` resolves `@ckd/mnemocode-wasm/*` to the page's own profile when a page is built; `tsconfig.json` maps the same names to the multi-chain Deriver's types, which hold every module, for type checking and tests.

A selective build (`--coins`, `--features`) still embeds the whole file of its page: the file is one upstream unit. The composition gates check what this project's own modules reach; `--exclude mnemocode` removes MnemoCode from the Deriver entirely, and `--exclude mnemocode-cards` removes the card and heir-sheet controls, while the Deriver's file keeps MnemoCode's card module.

## What this project adds

- The wrappers in `packages/recovery-backup/src/mnemocode*.ts`: loading (`mnemocode-module.ts`, `mnemocode-engine.ts`), encode and decode (`mnemocode.ts`), searches (`mnemocode-search.ts`), shares (`mnemocode-shares.ts`), wallet evidence (`mnemocode-wallet.ts`), re-encoding, marked codes, backup checks, the word table, cards and their QR choice, the heirs' sheet, cross-stitch patterns (`mnemocode-stitch.ts`), QR codes with a hidden record (`mnemocode-hidden-qr.ts`) and the self-test. They translate between the binding and the page; MnemoCode makes every decision.
- The facts the binding does not export, in `mnemocode-facts.ts`: the modes and forms in MnemoCode's order, which mode names a last word to remember and needs the wallet for a date search, the share forms and their names, which forms MnemoCode writes only masked, and the texts the page shows beside results.
- The names and address forms of the coins whose addresses the wallet question compares (`mnemocode-offered-coins.ts`); MnemoCode reads the coin from the address, and the page names the coins it was read as. A build with fewer coins, and the Dash Community Edition, get a generated module with only their own coins, so that they neither offer nor name another coin; the page narrows an address to the build's own coins.
- Two BIP39 facts that need no MnemoCode: the hints below a seed phrase being typed (`packages/crypto-core/src/bip39-word-hints.ts`), so that chosen words have hints in every build, and the checksum bits of a word candidate's last word in the candidate tables.
- The page: its tabs, fields, workers, downloads and ZIP files (`fflate`).

## Loading and lifetime

The startup checks compile the page's file once and instantiate it in the page. A search, restore or repair runs in a worker of its own, which is given the compiled module with the job, and the page's BIP39 English list before its script; Cancel terminates the worker and with it everything it held.

Secret text crosses into the binding as JavaScript strings, which MnemoCode copies into memory it wipes. Refusals are errors with a read-only `code`. After a `WebAssembly.RuntimeError` an instance must not be used again; the glue keeps one instance for each page, so `mnemocode-engine.ts` guards every export and turns MnemoCode off until the page is loaded again.

Long searches are stepped as MnemoCode's command line steps them: a timed pace sample, then a plan that asks first where the person's limit is exceeded or the search would take more than twelve hours, then steps until it ends.

## Cards and the heirs' sheet

MnemoCode draws the cards and the heirs' sheet itself, as PDF, PNG and JPEG. The page keeps MnemoCode's card session for the working session, so that the details MnemoCode invents stay the same, and keeps the plan of a backup's cards, decoys included, while the same backup is saved again in the same design, so that its PDF and its images show the same cards. Source changes, Clear and page departure forget both.

## Cross-stitch patterns

MnemoCode's SeedStitch (its `docs/SEEDSTITCH.md`) hides a phrase masked with MnemoCode Seedshift or the Original Seedshift, or with Direct the phrase itself, in the legend of a cross-stitch pattern made from a picture. Encode's "Cross-stitch pattern" takes the phrase, the mode and the dates of Encode, a PNG, JPEG or WebP picture, the fabric of MnemoCode's menu and a size: the sheets from A6 to A2 that hold the picture, as MnemoCode's `StitchSizes` gives them with their stitches and centimetres (read through `count`, `name(i)` and `first`), or a width typed in centimetres or stitches; where no width in millimetres gives the stitches allowed, `StitchSizes` gives no centimetre range and the page offers stitches only. MnemoCode makes the pattern and its PDF for that fabric in the worker, as it makes searches. With the Original Seedshift the page shows the word to remember (`StitchPattern.originalLastWord`), as Encode and a split show theirs (`EncodedBackup.originalLastWord`, `SplitShares.originalLastWord`). As at MnemoCode's terminal, a picture that cannot be used or cannot hold the phrase is answered with another picture or size while the phrase and dates stay typed.

The legend does not say whether or how the phrase was masked: MnemoCode reads a legend line into the word numbers of its phrase, and Decode, Re-encode and Forgotten's date search take them with the transformation mode chosen, as MnemoCode's Decode asks whether Seedshift was used and which. Legends of patterns made before MnemoCode 0.2.0 without Seedshift or with the Original Seedshift no longer read; those made with MnemoCode Seedshift still do. Decode and Re-encode also open the pattern's PDF, whose key page keeps the legend line (`readStitchPdf`); the page compares the file's size with `stitchPdfMaxBytes()` before it reads the file, since the bytes are copied into MnemoCode's memory before it can refuse them. A PDF that another program saved again keeps none, and the legend is then typed from the key. MnemoCode corrects one mistyped row; the page names that row so that it is checked on the paper, or asks for every row to be checked where a change of more than one row gives the phrase (`corrected` without `correctedRow`).

## Backups from files and folders

Decode, Re-encode and Restore read backups from files, as MnemoCode's Autodetect reads a folder (its `files` module): "From files or a folder" takes several files or a whole folder, whose paths below it name the files. The page bounds a pick as MnemoCode's command line reads a folder: only files whose names end in .pdf, .png, .jpg or .jpeg, in any case, are read, and the others are counted with the files that hold nothing MnemoCode reads, without using up the limit; of those, files more than `backupFolderMaxDepth()` folders (6) below the folder picked are left aside, the others are taken in the command line's order (a folder's files by name, then each folder inside it) up to `backupFolderMaxFiles()` (1,024), and each file over `backupFileMaxBytes()` (64 MiB) is set aside by name; a folder has no byte limit of its own, and the page says how many files it left aside. It hands the others to MnemoCode one at a time (`BackupFiles.add`), wiping each file's bytes after it and giving the page a turn, so that progress shows and Cancel stops between files. MnemoCode lists every backup and every set of shares it found (`FoundBackups`), with the files it was read from, the members of a set found with the group of each (`groups`) and how many are needed, why an entry is incomplete (`trouble`, also for two different shares with the same number) and what is wrong with files it does not need, such as a damaged share beyond the threshold (`warning`); files of anything else are counted. The list holds nothing secret: only the entry chosen gives its codes or shares, which fill the tab as if typed, and the list is freed. A backup's form is MnemoCode's (`FoundBackups.form`: english, indexes, unicode, colors-unicode, colors or legend); codes of printed cards come with the question of the word count, since their last cards are decoys. Decode hands a set of shares to Restore; Re-encode takes backups and Restore sets of shares.

## Share patterns

Encode's cross-stitch pattern can be split into Shamir shares (`StitchShares`), as `stitch --threshold --shares` splits it: one pattern of the same picture for each share, with its legend and its PDF (`share-N-pattern.pdf`), each share's rows and how far it looks from the picture (`rows`, `seenDifference`) as a single pattern reports them, every legend line in one text file, and the Original Seedshift's word to remember. Restore reads a share pattern's legend line typed among the shares (`readStitchShareLegend`, with the row read as misread named), and its PDF through "From files or a folder"; a share's legend typed into Decode goes to Restore. The sheet for heirs is also made for a pattern and for share patterns (`HeirPage.patternSheet`, `patternSharesSheet`).

## Photos and MP3 files

MnemoCode 0.2.0 holds no steganography, so the Deriver offers no photo or MP3 hiding. The page takes it again with a MnemoCode build that holds it.

## QR codes with a hidden record

MnemoCode's hidden QR (its `docs/HIDDEN_QR.md`) shows a public text to ordinary scanners and keeps an exact record after the QR's terminator. The card export asks where the QR code goes, as one choice, as MnemoCode's menu asks it: none, an ordinary one or one with hidden data, in the cards only, in the cards and as a PNG file, or only as a PNG file. A sheet's QR keeps the record behind the printed contact (`CardExport.setHiddenQr`). Every PNG file is the QR code exactly as a sheet prints it, saved as `qr-code.png`, or `share-N-qr-code.png` for each share: where the sheets print one, MnemoCode's own image of it (`CardPlan.qrPng`, `ShareCards.qrPng`); where they print none, MnemoCode's `qrPng` of what a sheet's QR would hold, or with hidden data `CardExport.hiddenQrPng` of it, behind the contact the cards print, which the card session keeps (`useSession` comes first). The page holds each image until it is saved, then wipes it; a new export, a changed input or leaving the page wipes it too. The SeedQR tab uses the same pair (`packages/recovery-backup/src/hidden-seedqr.ts`): Encode can keep a Standard SeedQR's digits as the hidden record behind a decoy text (`hiddenQrPng`), and its image import reads a PNG's record first (`readHiddenQrPng`), takes a Standard SeedQR and refuses any other record; only a build with both `seedqr` and `mnemocode` has it. Every MnemoCode QR image import, and SeedQR's, tries `readHiddenQrPng` on a PNG first and reads the image as an ordinary QR when MnemoCode finds no hidden record, when its PNG admission refuses the file (it reads at most 4096 pixels a side and 2 megapixels, the page's own import 8 megapixels), or while MnemoCode is still loading or stopped after an internal error. The page then says why the record went unread (`readHiddenQrRecord`): in the refusal when the field takes nothing the image gives, and otherwise in a note under the field (`packages/shared-ui/src/qr-image-import.ts`).

## In the Discovery Scanner

The Scanner's `seed-discovery` feature opens the candidate lists that MnemoCode and the Deriver save (`apps/discovery-scanner/src/candidate-list-import.ts`) with the Scanner's MnemoCode file. The Secret Vault forbids workers (`worker-src 'none'`), so a list encrypted with a passphrase is opened on the page itself. An explicit plaintext-list checkbox also admits an unencrypted MNCL list. The Scanner's composition gate fails a build without `seed-discovery` that still holds the list import.

## SSKR

The standalone SSKR panel keeps `packages/recovery-sskr-wasm`, MnemoCode's SSKR engine with its own Rust closure and notices, and its own copy of MnemoCode's bridge checks (`packages/recovery-backup/src/sskr-bridge.ts`). MnemoCode's own shares (split, restore, repair) run in MnemoCode's WebAssembly, without Seedshift or with either Seedshift.

## Not offered by the binding

The TypeScript version of MnemoCode offered some things that MnemoCode's binding does not: a JSON export of a backup, hints while shares are typed (MnemoCode's command line has them, its binding does not export them), and the kind of a word hint. The page leaves them out rather than rebuild MnemoCode's rules.

## The Original Seedshift's last word

Decode and Restore hand the last word that Encode named to MnemoCode (`ReadBackup.decode(form, mode, dates, lastWord)`, which keeps the word count of `ReadBackup.read`, and `Recovery.restoreShares(…, lastWord)`), only in the Original Seedshift; another mode leaves a word typed aside. Where its codes give two phrases, MnemoCode picks the one; without the word it gives both. It refuses a word for codes that give one phrase (`core.re-encoding.last-word-not-taken`) and a word that is no single English word or does not fit the codes (`core.re-encoding.no-such-last-word`); the page shows these, and `core.encoded-backup.last-word-does-not-fit` and `core.encoded-backup.codes-give-several-phrases`, in its own words (`LAST_WORD_REFUSALS`). In a restore without a wallet, a word that fits no phrase of the shares and dates is refused (`core.share-restore.last-word-fits-no-phrase`), as are shares and dates that give no phrase with a valid checksum (`core.share-restore.no-valid-phrase`); `SearchResult.code` names them, and the page says which fields to check, as MnemoCode's command line offers to change them: the last word, the dates, a share, whether Seedshift was used (`sharesGiveNoPhrase`). With a wallet, MnemoCode's message that no phrase matches it stays. Re-encode takes the word through `ReEncoding`, which confirms the phrase before it is encoded again.

## Updating

```sh
pnpm sync:mnemocode --archive <mnemocode-X.Y.Z-wasm.tar> --source <mnemocode checkout> [--ref vX.Y.Z] [--unreleased <why>]
pnpm verify:mnemocode # offline check of the vendored files against source.json
```

The archive is MnemoCode's canonical WASM archive of the commit, from its release. Check its signature first, as MnemoCode's [download verification](https://github.com/hobby-eng/mnemocode/blob/main/docs/CLI.md#download-verification) describes. With `--ref`, the commit and the licence files come from that tag in the checkout's history, whatever its working tree holds; without it, from a clean HEAD, and the command refuses a checkout with uncommitted changes. A commit without a release tag is refused unless `--unreleased` says why. From the archive it extracts and copies only each profile's `modules.json`, `mnemocode.js`, `mnemocode.d.ts` and `mnemocode.wasm`, each of which must be a regular file, and it refuses an archive whose profile folders hold anything else, a link among them. It writes the three profiles, MnemoCode's licence, notice and third-party notices, and `source.json`, which records the commit, the version, the archive's SHA-256 and the SHA-256 of every file.

## Builds and the network

Every supported build first runs `pnpm verify:provenance`:

- Local integrity, mandatory and offline: the build stops if a vendored file differs from `source.json`, if the file set changes, or if a profile's `modules.json` names another version.
- Commit availability, best effort: the command asks `api.github.com` whether the pinned MnemoCode commit exists. The request carries only the public repository name and commit, never wallet data. If GitHub names a different commit, the build stops; if it does not answer, the build continues on the local hashes with a warning.

An intake marked unreleased is refused in CI and in the reproducible container: a tagged MnemoCode release is required before these tools are released. The files vendored now are MnemoCode's release v0.2.0, commit `02c903c`: its signed `mnemocode-0.2.0-wasm.tar`, whose `SHA256SUMS` signature was checked against the release key `28FC51B1DB80DF2101128CB30EDD4814591DD095`, vendored with `--ref v0.2.0`. Version 0.2.0 brings the Original Seedshift's word to remember, taken by decode and restore, the legend that leaves the Seedshift to ask, the `files` module for card files and folders with its limits, forms and groups, share patterns, QR images as printed, and no steganography. [RELEASING.md](../RELEASING.md) describes the provenance check for every reviewed upstream.
