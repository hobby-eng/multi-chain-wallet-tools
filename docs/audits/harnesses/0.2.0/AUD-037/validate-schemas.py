import json
import pathlib
import jsonschema
from referencing import Registry
from referencing.jsonschema import DRAFT202012

ROOT = pathlib.Path(__file__).resolve().parents[5]
WORKSPACE = ROOT.parent


def load(path):
    def pairs(items):
        out = {}
        for key, value in items:
            if key in out:
                raise ValueError(f"duplicate key {key}")
            out[key] = value
        return out

    return json.loads(pathlib.Path(path).read_text(), object_pairs_hook=pairs)


shared = load(WORKSPACE / ".github/audits/audit-report.schema.json")
rust = load(WORKSPACE / ".github/audits/audit-report-rust.schema.json")
version_schema = load(WORKSPACE / ".github/audits/audit-version.schema.json")
registry = Registry().with_resources(
    [(schema["$id"], DRAFT202012.create_resource(schema)) for schema in [shared, rust, version_schema]]
)
version = load(ROOT / "docs/audits/json/0.2.0.json")
assert len(version["rounds"]) == 3
for report in version["rounds"]:
    for schema in [shared, rust]:
        jsonschema.Draft202012Validator(schema, registry=registry).validate(report)
jsonschema.Draft202012Validator(version_schema, registry=registry).validate(version)
report = version["rounds"][2]
ids = [row["id"] for row in report["findings"]]
assert len(ids) == len(set(ids)) == 17
assert report["auditId"] == "AUD-037"
assert report["snapshot"]["commit"] == "3f1033af5ef2410646f0c3748ddbfccca1df86d5"
assert len(report["remediation"]) == 21
assert len({row["id"] for row in report["remediation"]}) == 21
assert len(report["checks"]) == 40
assert len(report["targetMatrix"]) == 24
register_ids = [row["id"] for row in version["register"]]
assert len(register_ids) == len(set(register_ids))
assert all(identifier in (ROOT / "docs/audits/0.2.0.md").read_text() for identifier in ids)
print("PASS schemas, three rounds, 17 new findings, 21 current remediations, 40 checks, 24 targets")
