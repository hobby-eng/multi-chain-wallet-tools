# MnemoCode source

The Derivation Tool's `mnemocode` and `mnemocode-cards` build features and the candidate-list import of the
Discovery Scanner contain no implementation of MnemoCode's rules, with one exception: the invented
card identities that a decoy's Generate copies (see "What this project adds").

They run MnemoCode's own WebAssembly, built from
[hobby-eng/mnemocode](https://github.com/hobby-eng/mnemocode) (the Rust version) and vendored byte
for byte in `packages/recovery-mnemocode-wasm/`. The pages stay TypeScript;
MnemoCode is their backend.

## One file for each page

MnemoCode builds one WebAssembly file for each page (its ADR 0007, from its `wasm-profiles.json`),
so that a page embeds only the modules it uses:

| Profile                         | Used by                                | Holds                                                                                                                         |
| ------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `multi-chain/key-derivation`    | The Multi-Chain Derivation Tool        | Every module (phrase, wallet, QR, candidates, SSKR, recovery, cards, embroidery, files), the 13 card designs and the 12 coins |
| `dash-community/key-derivation` | The Dash Community Derivation Tool     | Every module, the 13 card designs and Dash only                                                                               |
| `multi-chain/discovery-scanner` | The Discovery Scanner of both editions | Candidate lists only, with no coin                                                                                            |

Each profile folder holds `mnemocode.wasm`, the wasm-bindgen glue `mnemocode.js`, its types
`mnemocode.d.ts` and `modules.json` (the version, modules, units and file hashes).
`tooling/mnemocode-wasm-plugin.mjs` resolves `@ckd/mnemocode-wasm/*` to the page's own profile when
a page is built; `tsconfig.json` maps the same names to the multi-chain Derivation Tool's types, which hold
every module, for type checking and tests.

A selective build (`--coins`, `--features`) still embeds the whole file of its page: the file is
one upstream unit. The composition gates check what this project's own modules reach;
`--exclude mnemocode` removes MnemoCode from the Derivation Tool entirely, and `--exclude mnemocode-cards`
removes the card and heir-sheet controls, while the Derivation Tool's file keeps MnemoCode's card module.

## What this project adds

- The wrappers in `packages/recovery-backup/src/mnemocode*.ts`: loading (`mnemocode-module.ts`,
  `mnemocode-engine.ts`), encode and decode (`mnemocode.ts`), the reading of a backup as the person
  lays it out (`mnemocode-reading.ts`), repair words (`mnemocode-repair.ts`), searches
  (`mnemocode-search.ts`), shares (`mnemocode-shares.ts`), wallet evidence (`mnemocode-wallet.ts`),
  re-encoding, marked codes, backup checks, the word table, cards and their QR choice, the heirs'
  sheet, cross-stitch patterns (`mnemocode-stitch.ts`), QR codes with a hidden record
  (`mnemocode-hidden-qr.ts`) and the self-test. They translate between the binding and the page;
  MnemoCode makes every decision.
- The facts the binding does not export, in `mnemocode-facts.ts`: the modes and forms in
  MnemoCode's order, which mode names a last word to remember and needs the wallet for a date
  search, the share forms and their names, which forms MnemoCode writes only masked, and the texts
  the page shows beside results.
- The names and address forms of the coins whose addresses the wallet question compares
  (`mnemocode-offered-coins.ts`); MnemoCode reads the coin from the address, and the page names the
  coins it was read as. A build with fewer coins, and the Dash Community Edition, get a generated
  module with only their own coins, so that they neither offer nor name another coin; the page
  narrows an address to the build's own coins.
- The invented values that a hidden QR's decoy offers under Generate (`decoy-sample-data.ts` and
  `decoy-samples.ts` in `packages/recovery-backup/src/`). The binding does not export the
  identities on MnemoCode's business cards, so the person names, the employers and roles of each
  sector, the shared roles and the rule that makes a company's `.example` domain are copied from
  its `crates/mnemocode-cards/src/details.rs` at 0.3.0. The other lists are this project's own.
- One BIP39 fact that needs no MnemoCode: the hints below a seed phrase being typed
  (`packages/crypto-core/src/bip39-word-hints.ts`), so that chosen words have hints in every build.
- The page: its tabs, fields, workers, downloads and ZIP files (`fflate`).

## Loading and lifetime

The startup checks compile the page's file once and instantiate it in the page. A search, restore
or repair runs in a worker of its own, which is given the compiled module with the job, and the
page's BIP39 English list before its script; Cancel terminates the worker and with
it everything it held.

Secret text crosses into the binding as JavaScript strings, which MnemoCode copies into memory it
wipes. Refusals are errors with a read-only `code`. After a `WebAssembly.RuntimeError` an instance
must not be used again; the glue keeps one instance for each page, so `mnemocode-engine.ts` guards
every export and turns MnemoCode off until the page is loaded again.

Long searches are stepped as MnemoCode's command line steps them: a timed pace sample, then a plan
that asks first where the person's limit is exceeded or the search would take more than twelve
hours, then steps until it ends.

## Cards and the heirs' sheet

MnemoCode draws the cards and the heirs' sheet itself, as PDF, PNG and JPEG. The page keeps
MnemoCode's card session for the working session, so that the details MnemoCode invents stay the
same, and keeps the plan of a backup's cards, decoys included, while the same backup is saved again
in the same design, so that its PDF and its images show the same cards.

Source changes, Clear and page departure forget both.

## Cross-stitch patterns

MnemoCode's SeedStitch (its `docs/SEEDSTITCH.md`) hides a phrase masked with MnemoCode Seedshift or
the Original Seedshift, or with Direct the phrase itself, in the legend of a cross-stitch pattern
made from a picture.

Encode's sixth representation, Embroidery, as MnemoCode's menu lists it among the forms, takes the
phrase, the mode and the dates of Encode, a PNG, JPEG or WebP picture, the fabric of MnemoCode's
menu and a size: the sheets from A6 to A2 that hold the picture, as MnemoCode's `StitchSizes` gives
them with their stitches and centimetres (read through `count`, `name(i)` and `first`), or a width
typed in centimetres or stitches; where no width in millimetres gives the stitches allowed,
`StitchSizes` gives no centimetre range and the page offers stitches only.

MnemoCode makes the pattern and its PDF for that fabric in the worker, as it makes searches. With
the Original Seedshift the page shows the word to remember (`StitchPattern.originalLastWord`), as
Encode and a split show theirs (`EncodedBackup.originalLastWord`, `SplitShares.originalLastWord`).

As at MnemoCode's terminal, a picture that cannot be used or cannot hold the phrase is answered
with another picture or size while the phrase and dates stay typed. Its settings come before the
dates, as MnemoCode asks them, and its result takes the place of the codes': the legend, the PDF,
the legend line as a text file and as a QR code image (MnemoCode's `qrPng`,
`cross-stitch-legend.png`), as `stitch --output` and `--qr` save them, and the phrase after
Seedshift where it is asked for (`EncodedBackup` in English words,
as `--show-masked-words` shows it).

MnemoCode's Re-encode offers the five forms of codes only, so Re-encode has no Embroidery of its
own; its confirmed phrase goes to Encode, which offers it.

The legend does not say whether or how the phrase was masked: MnemoCode reads a legend line into
the word numbers of its phrase, and Decode, Re-encode and Forgotten's date search take them with
the transformation mode chosen, as MnemoCode's Decode asks whether Seedshift was used and which.

Legends of patterns made before MnemoCode 0.2.0 without Seedshift or with the Original Seedshift no
longer read; those made with MnemoCode Seedshift still do. Decode and Re-encode also open the
pattern's PDF, whose key page keeps the legend line (`readStitchPdf`); the page compares the file's
size with `stitchPdfMaxBytes()` before it reads the file, since the bytes are copied into
MnemoCode's memory before it can refuse them.

A PDF that another program saved again keeps none, and the legend is then typed from the key.
MnemoCode corrects one mistyped row; the page names that row so that it is checked on the paper, or
asks for every row to be checked where a change of more than one row gives the phrase (`corrected`
without `correctedRow`).

## Encode's pipeline

Encode asks a new backup's questions as MnemoCode's menu asks them, in stages on one page: the seed
phrase, the Seedshift, the form (the five forms of codes or Embroidery), the split (MnemoCode's
usual share sets), the form's details (repair words for one copy of codes, cards for codes in
Unicode or colours, the pattern's picture, fabric and size), the extras (the masked phrase, the
sheet for heirs) and last the dates.

One press of Encode runs the backup step that the form and split name, then every extra chosen
(`recovery-mnemocode-backup-steps.ts`); each part registers its step only where the build has it.

The sheet for heirs takes its facts from the same choices (`recovery-mnemocode-backup-plan.ts`),
the length of a phrase linked from Generate & Derive
from `LinkedSources.linkedWordCount`, never its words.

A backup without a split is saved as one ZIP; each share's files, and the sheet beside them, have
their own Save buttons. MnemoCode draws the cards of every share into one file, which its button
names. Re-encode is the first stage of the same pipeline: its confirmed phrase goes on to Encode.

## Backups from files and folders

Decode, Re-encode and Restore read backups from files, as MnemoCode's Autodetect reads a folder
(its `files` module): "From files or a folder" takes several files or a whole folder, whose paths
below it name the files.

The page bounds a pick as MnemoCode's command line reads a folder: only files whose names end in
.pdf, .png, .jpg or .jpeg, in any case, are read, and the others are counted with the files that
hold nothing MnemoCode reads, without using up the limit; of those, files more than
`backupFolderMaxDepth()` folders (6) below the folder picked are left aside, the others are taken
in the command line's order (a folder's files by name, then each folder inside it) up to
`backupFolderMaxFiles()` (1,024), and each file over `backupFileMaxBytes()` (64 MiB) is set aside
by name; a folder has no byte limit of its own, and the page says how many files it left aside.

It hands the others to MnemoCode one at a time (`BackupFiles.add`), wiping each file's bytes after
it and giving the page a turn, so that progress shows and Cancel stops between files. MnemoCode
lists every backup and every set of shares it found (`FoundBackups`), with the files it was read
from, the members of a set found with the group of each (`groups`) and how many are needed, why an
entry is incomplete (`trouble`, also for two different shares with the same number) and what is
wrong with files it does not need, such as a damaged share beyond the threshold (`warning`); files
of anything else are counted.

The list holds nothing secret: only the entry chosen gives its codes or shares, which fill the tab
as if typed, and the list is freed. A backup's form is MnemoCode's (`FoundBackups.form`: english,
indexes, unicode, colors-unicode, colors or legend); codes of printed cards come with the question
of the word count, since their last cards are decoys.

Decode hands a set of shares to Restore; Re-encode takes backups and Restore sets of shares. Files
of anything else, a QR code that holds no backup and files past the card codes that one pick reads
are counted among the files that gave nothing (`FoundBackups.other`).

Where a pick is read only in part, because it held more files than MnemoCode reads or, with
MnemoCode's builds from 0e9e79f, its cards held more codes than one pick reads
(`FoundBackups.incomplete`, read where the build has it), the page says so and that none of those
found is the only one or known to be complete; it never fills a tab with an entry by itself.

The finished list takes over what was read: `BackupFiles.finish` consumes the object even where it
refuses, and the page does not free it again.

## Share patterns

Encode's cross-stitch pattern can be split into Shamir shares (`StitchShares`), as
`stitch --threshold --shares` splits it: one pattern of the same picture for each share, with its
legend and its PDF (`share-N-pattern.pdf`), each share's rows and how far it looks from the picture
(`rows`, `seenDifference`) as a single pattern reports them, each share's legend line in a text
file of its own (`share-N-legend.txt`) and a QR code image of it (`share-N-qr.png`, as `--qr-dir`
saves them), and the Original Seedshift's word to remember.

Unlike `--output`, which writes every legend line into one file, the page keeps each share's files
apart, so that no single file holds the set. A build without SSKR, which has no Restore, offers no
split of a pattern.

Restore reads a share pattern's legend line typed among the shares (`readStitchShareLegend`, with
the row read as misread named), and its PDF through "From files or a folder"; a share's legend
typed into Decode goes to Restore.

The sheet for heirs is also made for a pattern and for share patterns (`HeirPage.patternSheet`,
`patternSharesSheet`).

## Photos and MP3 files

MnemoCode holds no steganography since 0.2.0, so the Derivation Tool offers no photo or MP3 hiding. The
page takes it again with a MnemoCode build that holds it.

## QR codes with a hidden record

MnemoCode's hidden QR (its `docs/HIDDEN_QR.md`) shows a public text to ordinary scanners and keeps
an exact record after the QR's terminator. Encode asks for the QR code once, in its fifth stage, as
MnemoCode's menu asks "Add a QR code?": none, an ordinary one, or one hidden in a decoy QR.

Encode makes it with the backup, of the codes as written or of each share, as MnemoCode's
`encode --qr --qr-hidden --qr-text` and its share QR folders do: MnemoCode's `qrPng`, or
`hiddenQrPng` behind the decoy (`apps/key-derivation/src/ui/recovery-mnemocode-encode-qr.ts`).

A backup's ZIP holds it as `qr-code.png`; each share's is saved from the result. The cards print
the same choice on their sheets, a hidden one behind the contact the cards print, which the card
session keeps (`CardExport.setHiddenQr`); separate business cards print none.

The result's QR code block shows each PNG itself, concealed until Show, with Save as PNG only while
it is shown, and a new backup, a changed input or leaving the page wipes the PNG and its pixels
(`packages/shared-ui/src/qr-image-view.ts` draws the PNG's own pixels).

The Preview cards tab offers no QR code or an ordinary one in its sample cards, as MnemoCode's
`preview` does. The SeedQR tab uses the same pair
(`packages/recovery-backup/src/hidden-seedqr.ts`): Encode can keep a Standard SeedQR's digits as
the hidden record behind a decoy text (`hiddenQrPng`), and its image import reads a PNG's record
first (`readHiddenQrPng`), takes a Standard SeedQR and refuses any other record; only a build with
both `seedqr` and `mnemocode` has it.

The decoy of Encode's QR code is chosen in the same kinds as the SeedQR tab's (a contact card, a
website, a plain text, a Wi-Fi network, an email, a phone number or a place;
`packages/recovery-backup/src/decoy-qr-text.ts`, whose startup known
answers come with `mnemocode`).

Every MnemoCode QR image import, and SeedQR's, tries `readHiddenQrPng` on a PNG first and reads the
image as an ordinary QR when MnemoCode finds no hidden record, when its PNG admission refuses the
file (it reads at most 4096 pixels a side and 2 megapixels, the page's own import 8 megapixels), or
while MnemoCode is still loading or stopped after an internal error.

The page then says why the record went unread (`readHiddenQrRecord`): in the refusal when the field
takes nothing the image gives, and otherwise in a note under the field
(`packages/shared-ui/src/qr-image-import.ts`).

## In the Discovery Scanner

The Scanner's `seed-discovery` feature opens the candidate lists that MnemoCode and the Derivation Tool
save (`apps/discovery-scanner/src/candidate-list-import.ts`) with the Scanner's MnemoCode file.

The Secret Vault forbids workers (`worker-src 'none'`), so a list encrypted with a passphrase is
opened on the page itself. An explicit plaintext-list checkbox also admits an unencrypted MNCL
list. The Scanner's composition gate fails a build without `seed-discovery` that
still holds the list import.

## SSKR

The standalone SSKR panel makes its shares with MnemoCode's `SplitShares.splitGroups` and reads
them with `RestoredShares.restore` (`packages/recovery-backup/src/sskr.ts`): a BIP39 phrase split
into up to 16 groups of up to 16 shares, a threshold across the groups and one in each, written as
Compact UR (`ur`) or Bytewords (`words`), and restored from shares in any
form MnemoCode reads, mixed.

The page admits the groups first (`SskrGroupPolicy`, which Seed Envelope's SSKR permits also take),
and MnemoCode refuses what SSKR's limits or its own rule refuse (`sskr.split.groups`): a member
threshold of 1 only for a group of one share, which the earlier SSKR module
allowed for larger groups too.

For the same randomness, MnemoCode's shares are byte for byte those of that module
(`packages/recovery-backup/tests/sskr.test.ts`, recorded for one fixed seed). The panel needs
MnemoCode, so the `sskr` feature needs `mnemocode`.

MnemoCode's own shares (split, restore, repair) run in MnemoCode's WebAssembly, without Seedshift
or with either Seedshift.

## Not offered by the binding

The TypeScript version of MnemoCode offered some things that MnemoCode's binding does not: a JSON
export of a backup, hints while shares are typed (MnemoCode's command line has them, its binding
does not export them), and the kind of a word hint. The page leaves them out rather than rebuild
MnemoCode's rules.

## Repair words and records

A backup in English words, word numbers or Unicode codes, made with Direct or MnemoCode Seedshift,
can carry 3 or 6 repair words after its codes (MnemoCode's
`docs/design/architect/adr/0013-repair-words.md`).

Encode asks "Add repair words?" where the mode and the form take them, and offers only No, with the
reason, for the Original Seedshift and the forms in colors; it shows the codes followed by the
repair words, every code apart (`EncodedBackup.repairCodes`), and saves the MNC2 record, which
names the words and the repair words (`repairRecord`).

Shares, cards and patterns take none. The check of a written copy passes the same count
(`checkBackup`'s seventh argument), so that each place the repair words put right, a miswritten
repair word included, is a finding, and the sheet for heirs names them (`HeirPage.encodedSheet`'s
fifth argument) and tells the heir to choose them in Decode.

Decode, Re-encode and Forgotten's date search ask "Do the codes end with repair words?" for raw
codes, since the codes do not say it, and read them through MnemoCode (`ReadBackup.repaired`): a
`?` in place of a code that cannot be read is filled, without a search, and a wrong code within
their reach is replaced.

The page counts no codes: with a word count chosen it reads that layout, and without one it takes
the one length of a phrase whose layout MnemoCode does not refuse with `repair.places`; where the
form is Auto-detect it takes the one form that reads every code, as MnemoCode's `Form::of_places`
does, the others refusing the codes as none of theirs.

The result names the places replaced and filled and how many codes were left to check the result
with, as MnemoCode's command line words it. A record names its own mode and form, an MNC2 record
its repair words too, so the questions are not used for
it (`ReadBackup.read`, `hasRecord`, `repairRead`).

A record, and the codes of a QR code or of a file other than printed cards, are read whole: the
word count, which leaves out the decoys of printed cards, never cuts them, and an MNC2 record is
held to a word count given, which MnemoCode refuses where it differs (MnemoCode's AUD-019-FUN001).

MnemoCode's `ReadBackup` reads MNC1 and MNC2 records alike; the page reads none
of a header's fields.

MnemoCode's entries that take codes (`ReEncoding`, `Recovery.dateSearch`, `MarkedCodes` and the
search of marked codes) read no record, and the binding gives no codes of a reading. The page gives
them the codes it read, put right by repair words or cut to the words of the phrase, as the English
words of the phrase those codes spell (`ReadBackup.decode` with no Seedshift), which hold the same
codes; marked codes, which cannot be decoded so, are the text typed, after a record's header
(`recordCodes`, the one place that knows a header ends with its last colon).

The refusals that name MnemoCode's own names of modes and forms (`repair.form`, `repair.mode`,
`record.repair-mode`) are shown in the page's words, with the last word's refusals and those of
shares without a digest (`PAGE_REFUSALS`); the others read as MnemoCode words them.

MnemoCode's self-test row "Repair words" runs in its phrase and recovery parts, which the Derivation Tool
runs at startup and in the full self-test.

## The Original Seedshift's last word

Encode asks the Seedshift dates last, after the mode, the representation, the repair words and the
masked words, as MnemoCode 0.3.0 asks them just before the seed phrase; the split, the cards, the
pattern and the sheet for heirs below Encode take the same dates.

Re-encode takes Shamir shares in place of codes, as MnemoCode's re-encode does, where the build has
MnemoCode's shares (`mnemocode` with `sskr`): the shares are restored first in MnemoCode's worker
with the old mode, dates and last word (`Recovery.restoreShares`, as Restore runs it, with its
progress and Cancel), and the phrase they give is confirmed like any old backup's
(`MnemoCodeReEncodingDraft.ofRestoredPhrase`, read as English words without Seedshift so that the
dates are not applied twice); where the shares give several phrases, the person chooses one by its
original fingerprint, never the first silently.

Decode and Restore hand the last word that Encode named to MnemoCode
(`ReadBackup.decode(form, mode, dates, lastWord)`, which keeps the word count of `ReadBackup.read`,
and `Recovery.restoreShares(…, lastWord)`), only in the Original Seedshift; another
mode leaves a word typed aside.

Where its codes give two phrases, MnemoCode picks the one; without the word it gives both. It
refuses a word for codes that give one phrase (`core.re-encoding.last-word-not-taken`) and a word
that is no single English word or does not fit the codes (`core.re-encoding.no-such-last-word`);
the page shows these, and `core.encoded-backup.last-word-does-not-fit` and
`core.encoded-backup.codes-give-several-phrases`, in its own words (`LAST_WORD_REFUSALS`).

In a restore without a wallet, a word that fits no phrase of the shares and dates is refused
(`core.share-restore.last-word-fits-no-phrase`), as are shares and dates that give no phrase with a
valid checksum (`core.share-restore.no-valid-phrase`); `SearchResult.code` names them, and the page
says which fields to check, as MnemoCode's command line offers to change them: the last word, the
dates, a share, whether Seedshift was used (`sharesGiveNoPhrase`).

With a wallet, MnemoCode's message that no phrase matches it stays. Re-encode takes the word
through `ReEncoding`, which confirms the phrase before it is encoded again.

## Updating

```sh
pnpm sync:mnemocode --archive <mnemocode-X.Y.Z-wasm.tar> --sums <SHA256SUMS> --source <mnemocode Git repository> --ref <vX.Y.Z or commit> (--signing-key <fingerprint> | --unreleased <what it is>)
pnpm verify:mnemocode # offline check of the vendored files against source.json
```

At each intake, compare `decoy-sample-data.ts` and the domain rule in `decoy-samples.ts` with
MnemoCode's `crates/mnemocode-cards/src/details.rs` of the new commit, and update both to match.

The archive is MnemoCode's canonical WASM archive of the commit, from its release, and `--sums` the
release's `SHA256SUMS`. Check the signature of `SHA256SUMS` first, as MnemoCode's
[download verification](https://github.com/hobby-eng/mnemocode/blob/main/docs/CLI.md#download-verification)
describes; the command refuses an archive that it does not list with its SHA-256.

The licence files come from the commit that `--ref` names, read from the Git repository with
`git ls-tree` and `git cat-file`, never from a working tree: the repository may be a checkout with
other changes, or a bare one, and a licence file that the commit holds as a link is refused.

A release tag of the archive's version needs `--signing-key`, the fingerprint of the key whose
signature of `SHA256SUMS` was checked; a commit without one is refused unless `--unreleased` says
what it is, and a tag of another version is refused; an option given without its value is refused
rather than left to a default.

From the archive it extracts and copies only each profile's `modules.json`, `mnemocode.js`,
`mnemocode.d.ts` and `mnemocode.wasm`, each of which must be a regular file, and it refuses an
archive whose profile folders hold anything else, a link among them.

It writes the three profiles, MnemoCode's licence, notice and third-party notices, and
`source.json`, which records the commit, the version, the tag, the release page and the signing key
or why there is no release, the archive's SHA-256, the SHA-256 of `SHA256SUMS` and
the SHA-256 of every file.

## Builds and the network

Every supported build first runs `pnpm verify:provenance`:

- Local integrity, mandatory and offline: the build stops if a vendored file differs from
  `source.json`, if the file set changes, or if a profile's `modules.json` names another version.
- Commit availability, best effort: the command asks `api.github.com` whether the pinned MnemoCode
  commit exists. The request carries only the public repository name and commit, never wallet data.
  If GitHub names a different commit, the build stops; if it does not answer, the build continues
  on the local hashes with a warning.

An intake marked unreleased is refused in CI and in the reproducible container: a tagged MnemoCode
release is required before these tools are released. The files vendored now are MnemoCode's release
v0.3.0, commit `adab897`: its signed `mnemocode-0.3.0-wasm.tar`, SHA-256
`392f9e494343846dfb314a330016a4aaa3bb7df14b5aa0b1f37f57cbddebe659`, whose `SHA256SUMS` signature
was checked against the release key `28FC51B1DB80DF2101128CB30EDD4814591DD095`, vendored with
`--ref v0.3.0`; the provenance check asks GitHub whether the tag names that commit.

Since 0.2.0 it brings repair words and MNC2 records, the split of a phrase into several Shamir
groups (`SplitShares.splitGroups`), the repair count of the check of a written copy (`checkBackup`)
and of the sheet for heirs (`HeirPage.encodedSheet`), one-word marks searched rather than refused,
QR codes of something other than a backup counted as other files of a folder, a folder whose cards
hold more codes than one pick reads named as read in part (`FoundBackups.incomplete`), a folder's
file names and folder read in Rust (`BackupFiles.add`, `BackupFiles.finish`), the refusal of marked
shares of a set that keeps no digest (`sskr.share-set.no-digest`, `sskr.share-input.no-digest`),
exact counts of a share repair, which refuses shares with every element marked, and the candidate
lists' refusal for lack of memory.

[RELEASING.md](RELEASING.md) describes the provenance check for every reviewed upstream.
