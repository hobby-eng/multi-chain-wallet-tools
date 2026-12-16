import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { entry, parseWorkflowYaml, text } from "./workflow-yaml.mjs";

const workflow = parseWorkflowYaml(
  readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8"),
);
const jobs = entry(workflow, "jobs");

describe("the release workflow runs whole before the tag (CI-05, AUD-035-BLD004)", () => {
  it("starts on a tag and by manual dispatch", () => {
    const triggers = entry(workflow, "on");
    expect(entry(triggers, "push")).toBeDefined();
    expect(entry(triggers, "workflow_dispatch")).toBeDefined();
  });

  it("publishes only for a tag, and runs every other job on both", () => {
    expect(text(entry(entry(jobs, "publish"), "if"))).toBe("github.event_name == 'push'");
    for (const name of [...jobs.entries.keys()].filter((key) => key !== "publish"))
      expect(entry(entry(jobs, name), "if"), name).toBeUndefined();
  });
});
