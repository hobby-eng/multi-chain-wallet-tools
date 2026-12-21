# Audit records

These files record the reviews of Multi-Chain Wallet Tools. Each review records a snapshot, its checks and its limits; it is an evidence report, not a certification or a proof that no other defect exists. Historical findings describe only the reviewed snapshot: for a build, use the latest audit and the `dist/verification-record.json` emitted for the build being evaluated.

Audits use one number sequence for the repository. Each version has one record: `<version>.md` and its JSON twin `json/<version>.json`. The Markdown opens with the version's audits and the register of its findings with their last recorded status; each audit's report follows as a section headed `## AUD-NNN — <UTC completion date> — <reviewed commit> — <verdict>`, and its record is a round of the JSON. A later audit is added to both files as text, never by parsing and writing them out again. Each audit's harness scripts are in `harnesses/<version>/AUD-NNN/`; its local evidence stays in `AUD-NNN-evidence/`, which Git ignores. New reports record the reviewer model and reasoning-effort level; historical reports retain only metadata that was actually recorded, and an unknown model or effort is marked as unknown rather than inferred.

Earlier reports follow version 1 of the audit procedure kept here, [FULL_AUDIT_GUIDE.md](../FULL_AUDIT_GUIDE.md) with [the audit report standard](AUDIT_STANDARD.md) and [the report template](AUDIT_TEMPLATE.md), and record their hashes. New audits follow version 2 of the workspace's audit procedure, which keeps all of version 1 and adds the checks for Rust crates and every target they are built for.

Finding IDs include a category, for example `AUD-018-DOC001` or `AUD-018-SEC001`; severity and remediation status are separate fields. Historical labels have been migrated; use [the alias mapping](LEGACY_FINDING_IDS.md) to resolve older references. The 2026-09-18 normalization changes presentation and identifiers, not the original audit execution or results.

## Audits

One row per audit, in number order. The verdict is the report's own stated conclusion, shortened; `not stated` marks a report that states none.

| Audit                       | Version           | Completed (UTC) | Reviewed commit | Verdict                                                 |
| --------------------------- | ----------------- | --------------- | --------------- | ------------------------------------------------------- |
| [AUD-001](0.1.4.md#aud-001) | [0.1.4](0.1.4.md) | 2026-09-08      | `b91957b`       | not a clean bill of health                              |
| [AUD-002](0.1.4.md#aud-002) | [0.1.4](0.1.4.md) | 2026-09-08      | `b91957b`       | fixes committed; release verification pending           |
| [AUD-003](0.1.4.md#aud-003) | [0.1.4](0.1.4.md) | 2026-09-09      | `22f7d04`       | not stated                                              |
| [AUD-004](0.1.4.md#aud-004) | [0.1.4](0.1.4.md) | 2026-09-12      | `ce65ea2`       | not ready for real-fund use                             |
| [AUD-005](0.1.4.md#aud-005) | [0.1.4](0.1.4.md) | 2026-09-12      | `ce65ea2`       | not stated                                              |
| [AUD-006](0.1.4.md#aud-006) | [0.1.4](0.1.4.md) | 2026-09-12      | `ce65ea2`       | edge cases survive the first remediation                |
| [AUD-007](0.1.4.md#aud-007) | [0.1.4](0.1.4.md) | 2026-09-12      | `51e6e67`       | defects block a release                                 |
| [AUD-008](0.1.4.md#aud-008) | [0.1.4](0.1.4.md) | 2026-09-12      | `37b608b`       | suitable for release-candidate review                   |
| [AUD-009](0.1.4.md#aud-009) | [0.1.4](0.1.4.md) | 2026-09-12      | `37b608b`       | release-candidate quality                               |
| [AUD-010](0.1.5.md#aud-010) | [0.1.5](0.1.5.md) | 2026-09-15      | `cdce70c`       | defects block the release process                       |
| [AUD-011](0.1.5.md#aud-011) | [0.1.5](0.1.5.md) | 2026-09-15      | `cdce70c`       | finding blocks the canonical release path               |
| [AUD-012](0.1.5.md#aud-012) | [0.1.5](0.1.5.md) | 2026-09-17      | `62f206e`       | not stated                                              |
| [AUD-013](0.1.5.md#aud-013) | [0.1.5](0.1.5.md) | 2026-09-17      | `6bbff3c`       | defects block release                                   |
| [AUD-014](0.1.5.md#aud-014) | [0.1.5](0.1.5.md) | 2026-09-17      | `e6a6d6b`       | release-blocking defect remains                         |
| [AUD-015](0.1.5.md#aud-015) | [0.1.5](0.1.5.md) | 2026-09-17      | not recorded    | not stated                                              |
| [AUD-016](0.1.5.md#aud-016) | [0.1.5](0.1.5.md) | 2026-09-17      | `8bdd92b`       | full Bitcoin Core compatibility not yet achieved        |
| [AUD-017](0.1.5.md#aud-017) | [0.1.5](0.1.5.md) | 2026-09-17      | `9bfacd2`       | four defects reproduced                                 |
| [AUD-018](0.1.5.md#aud-018) | [0.1.5](0.1.5.md) | 2026-09-29      | `5a967fa`       | in the reviewed parts no secret leaves the page         |
| [AUD-019](0.1.5.md#aud-019) | [0.1.5](0.1.5.md) | 2026-10-01      | `16358c3`       | no high or critical finding                             |
| [AUD-020](0.1.5.md#aud-020) | [0.1.5](0.1.5.md) | 2026-10-01      | `3e1966f`       | no critical, high, or medium finding                    |
| [AUD-021](0.1.5.md#aud-021) | [0.1.5](0.1.5.md) | 2026-10-03      | `2d2b7cc`       | fix the availability defect before publishing           |
| [AUD-022](0.1.5.md#aud-022) | [0.1.5](0.1.5.md) | 2026-10-06      | `c5b62c2`       | release acceptance not granted                          |
| [AUD-023](0.1.5.md#aud-023) | [0.1.5](0.1.5.md) | 2026-10-07      | `c5b62c2`       | no critical or high finding                             |
| [AUD-024](0.1.5.md#aud-024) | [0.1.5](0.1.5.md) | 2026-10-08      | `c5b62c2`       | issues block release of affected features               |
| [AUD-025](0.1.5.md#aud-025) | [0.1.5](0.1.5.md) | 2026-10-08      | `c5b62c2`       | no newly confirmed mapping/sampling defect              |
| [AUD-026](0.1.5.md#aud-026) | [0.1.5](0.1.5.md) | 2026-10-09      | `c5b62c2`       | not releasable as reviewed                              |
| [AUD-027](0.1.5.md#aud-027) | [0.1.5](0.1.5.md) | 2026-10-08      | `01e7913`       | seven findings pass, six remain open                    |
| [AUD-028](0.1.5.md#aud-028) | [0.1.5](0.1.5.md) | 2026-10-12      | `c5b62c2`       | incomplete baseline                                     |
| [AUD-029](0.1.5.md#aud-029) | [0.1.5](0.1.5.md) | 2026-10-12      | `c5b62c2`       | 28 original roots passed targeted verification          |
| [AUD-030](0.1.5.md#aud-030) | [0.1.5](0.1.5.md) | 2026-10-13      | `c5b62c2`       | gaps block full release                                 |
| [AUD-031](0.1.5.md#aud-031) | [0.1.5](0.1.5.md) | 2026-10-14      | `6c9ee37`       | browser/feature-matrix and release approval remain open |
| [AUD-032](0.1.5.md#aud-032) | [0.1.5](0.1.5.md) | 2026-10-14      | `0447031`       | Docker comparison required before release               |
| [AUD-033](0.1.5.md#aud-033) | [0.1.5](0.1.5.md) | 2026-10-15      | `8bdd37a`       | migration is partial                                    |
| [AUD-034](0.1.5.md#aud-034) | [0.1.5](0.1.5.md) | 2026-10-15      | `8bdd37a`       | baseline, not release acceptance                        |
| [AUD-035](0.2.0.md#aud-035) | [0.2.0](0.2.0.md) | 2026-12-15      | `46fee8e`       | FAIL                                                    |
| [AUD-036](0.2.0.md#aud-036) | [0.2.0](0.2.0.md) | 2026-12-16      | `a829285`       | FAIL                                                    |
| [AUD-037](0.2.0.md#aud-037) | [0.2.0](0.2.0.md) | 2026-12-17      | `3f1033a`       | FAIL                                                    |
| [AUD-038](0.2.0.md#aud-038) | [0.2.0](0.2.0.md) | 2026-12-18      | `7fa5de6`       | FAIL                                                    |
| [AUD-039](0.2.0.md#aud-039) | [0.2.0](0.2.0.md) | 2026-12-20      | `a3aafcc`       | FAIL                                                    |
| [AUD-040](0.2.0.md#aud-040) | [0.2.0](0.2.0.md) | 2026-12-21      | `c42c3f4`       | FAIL                                                    |
| [AUD-041](0.2.0.md#aud-041) | [0.2.0](0.2.0.md) | 2026-12-21      | `4cfaef8`       | FAIL                                                    |
| [AUD-042](0.2.0.md#aud-042) | [0.2.0](0.2.0.md) | 2026-12-21      | `a2c35ee`       | FAIL                                                    |

## Report file names

Until 2026-12-06 each audit was filed as a pair of its own, `AUD-NNN-<date>.md` and `.json`, with its harnesses in `AUD-NNN-harnesses/`. The collection by version ([report-versions](report-versions/README.md)) moved each report into its version's record and each harness folder to `harnesses/<version>/AUD-NNN/`, and keeps every former file recoverable byte for byte. A script that reads a report by its former file name, as the historical validators do, gets the pair back where it was filed with `node docs/audits/report-versions/collect.mjs recover AUD-NNN docs/audits`, which also writes back the former harness folder; remove both after the run. Reports written as `audit-NN-<date>` took the form `AUD-NNN-<date>` on 2026-10-14 ([report-names](report-names/README.md)). The former file names:

- `AUD-001-2026-09-08.md` and `AUD-001-2026-09-08.json`: [AUD-001](0.1.4.md#aud-001)
- `AUD-002-2026-09-08.md` and `AUD-002-2026-09-08.json`: [AUD-002](0.1.4.md#aud-002)
- `AUD-003-2026-09-09.md` and `AUD-003-2026-09-09.json`: [AUD-003](0.1.4.md#aud-003)
- `AUD-004-2026-09-12.md` and `AUD-004-2026-09-12.json`: [AUD-004](0.1.4.md#aud-004)
- `AUD-005-2026-09-12.md` and `AUD-005-2026-09-12.json`: [AUD-005](0.1.4.md#aud-005)
- `AUD-006-2026-09-12.md` and `AUD-006-2026-09-12.json`: [AUD-006](0.1.4.md#aud-006)
- `AUD-007-2026-09-12.md` and `AUD-007-2026-09-12.json`: [AUD-007](0.1.4.md#aud-007)
- `AUD-008-2026-09-12.md` and `AUD-008-2026-09-12.json`: [AUD-008](0.1.4.md#aud-008)
- `AUD-009-2026-09-12.md` and `AUD-009-2026-09-12.json`: [AUD-009](0.1.4.md#aud-009)
- `AUD-010-2026-09-15.md` and `AUD-010-2026-09-15.json`: [AUD-010](0.1.5.md#aud-010)
- `AUD-011-2026-09-15.md` and `AUD-011-2026-09-15.json`: [AUD-011](0.1.5.md#aud-011)
- `AUD-012-2026-09-17.md` and `AUD-012-2026-09-17.json`: [AUD-012](0.1.5.md#aud-012)
- `AUD-013-2026-09-17.md` and `AUD-013-2026-09-17.json`: [AUD-013](0.1.5.md#aud-013)
- `AUD-014-2026-09-17.md` and `AUD-014-2026-09-17.json`: [AUD-014](0.1.5.md#aud-014)
- `AUD-015-2026-09-17.md` and `AUD-015-2026-09-17.json`: [AUD-015](0.1.5.md#aud-015)
- `AUD-016-2026-09-17.md` and `AUD-016-2026-09-17.json`: [AUD-016](0.1.5.md#aud-016)
- `AUD-017-2026-09-17.md` and `AUD-017-2026-09-17.json`: [AUD-017](0.1.5.md#aud-017)
- `AUD-018-2026-09-29.md` and `AUD-018-2026-09-29.json`: [AUD-018](0.1.5.md#aud-018)
- `AUD-019-2026-10-01.md` and `AUD-019-2026-10-01.json`: [AUD-019](0.1.5.md#aud-019)
- `AUD-020-2026-10-01.md` and `AUD-020-2026-10-01.json`: [AUD-020](0.1.5.md#aud-020)
- `AUD-021-2026-10-03.md` and `AUD-021-2026-10-03.json`: [AUD-021](0.1.5.md#aud-021)
- `AUD-022-2026-10-06.md` and `AUD-022-2026-10-06.json`: [AUD-022](0.1.5.md#aud-022)
- `AUD-023-2026-10-07.md` and `AUD-023-2026-10-07.json`: [AUD-023](0.1.5.md#aud-023)
- `AUD-024-2026-10-08.md` and `AUD-024-2026-10-08.json`: [AUD-024](0.1.5.md#aud-024)
- `AUD-025-2026-10-08.md` and `AUD-025-2026-10-08.json`: [AUD-025](0.1.5.md#aud-025)
- `AUD-026-2026-10-09.md` and `AUD-026-2026-10-09.json`: [AUD-026](0.1.5.md#aud-026)
- `AUD-027-2026-10-08.md` and `AUD-027-2026-10-08.json`: [AUD-027](0.1.5.md#aud-027)
- `AUD-028-2026-10-12.md` and `AUD-028-2026-10-12.json`: [AUD-028](0.1.5.md#aud-028)
- `AUD-029-2026-10-12.md` and `AUD-029-2026-10-12.json`: [AUD-029](0.1.5.md#aud-029)
- `AUD-030-2026-10-13.md` and `AUD-030-2026-10-13.json`: [AUD-030](0.1.5.md#aud-030)
- `AUD-031-2026-10-14.md` and `AUD-031-2026-10-14.json`: [AUD-031](0.1.5.md#aud-031)
- `AUD-032-2026-10-14.md` and `AUD-032-2026-10-14.json`: [AUD-032](0.1.5.md#aud-032)
- `AUD-033-2026-10-15.md` and `AUD-033-2026-10-15.json`: [AUD-033](0.1.5.md#aud-033)
- `AUD-034-2026-10-15.md` and `AUD-034-2026-10-15.json`: [AUD-034](0.1.5.md#aud-034)

## Procedure changes

Each record pins the SHA-256 of the procedure files it followed. When one of them is edited later, [procedure-changes.json](procedure-changes.json) records the edit with its exact reverse edit, and every validator checks the pinned hash through [procedure_changes.py](procedure_changes.py), which recovers the audited bytes from the current file. The records keep the hashes they were reviewed with.

## Publication privacy

Published machine-owner paths use `/home/user/...`; report time zone is explicitly UTC (+00:00). Historical records retain their original instants and date precision. Privacy-only metadata does not rerun checks or change findings, counts, source or artifact hashes. Each record retains its pre-edit document hashes and original document bindings as provenance; updated document bindings identify publication bytes only. Raw local evidence remains unchanged. The [privacy metadata harness](harnesses/0.1.5/AUD-030/privacy-README.md) holds the rebind-only step that ran on 2026-10-13, after the documents were formatted; it worked on the report files as they were then filed and does not apply to the version records.
