# Check an archived audit

[Reports by version](../../docs/audits/README.md) · [Test scripts](../../docs/audits/harnesses/)

Run from the repository root. The first command checks the original reports and scripts against
their recorded SHA-256 hashes. The second restores a particular report pair and its scripts to
a directory of your choice. Use an empty output directory.

```sh
node test/audits/records/collect.mjs check
node test/audits/records/collect.mjs recover AUD-028 /path/to/empty-directory
```

The archive covers AUD-001 through AUD-034. A validator that still reads an old path needs the
recovered files at that path for the duration of the check. AUD-029 also reads the AUD-028 pair.
Some checks need local evidence or files from the companion repository.

| File                                        | Purpose                                                                                                   |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [Record](records/record.json)               | Original hashes and reversible edits for the reports and scripts                                          |
| [Procedure history](procedure-changes.json) | Edits that [the validator](procedure_changes.py) reverses in memory to verify the procedure an audit used |
| [Evidence reader](retained_evidence.py)     | Compares saved manifests, build files and logs with the reviewed snapshot                                 |
| [Rename history](renames.json)              | Original paths, hashes before and after the move, and changes to recorded references                      |
| [Name conversion](report_names.py)          | Applies the recorded name and hash changes to AUD-030's earlier evidence                                  |

The [original guide](../../docs/dev/FULL_AUDIT_GUIDE.md), [standard](../../docs/audits/AUDIT_STANDARD.md)
and [template](../../docs/audits/AUDIT_TEMPLATE.md) describe the procedure used by the early reports.
