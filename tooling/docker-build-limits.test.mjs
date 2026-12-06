import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DockerBuildLimits } from "./docker-build-limits.mjs";
import {
  DockerStageGraph,
  dockerInstructions,
  missingInstructions,
} from "./docker-stage-graph.mjs";

describe("bounded canonical build targets", () => {
  const graph = new DockerStageGraph(
    readFileSync(new URL("../Dockerfile.reproducible", import.meta.url), "utf8"),
  );

  it("regenerates WASM without running full release checks", () => {
    const commands = graph.runCommands("wasm-artifacts").join("\n");
    expect(commands).toContain("build-all-wasm.mjs");
    expect(commands).not.toMatch(/\bpnpm\s+(?:verify\b|build:matrix:smoke\b)/u);
  });

  it("keeps every mandatory release gate in the complete artifact target", () => {
    const commands = graph.runCommands("artifacts").join("\n");
    for (const required of [
      "pnpm verify",
      "pnpm build:matrix:smoke",
      "verify /tmp/committed-generated",
    ])
      expect(commands).toContain(required);
  });

  it("expresses memory, no extra swap and CPU limits as Docker resource arguments", () => {
    expect(new DockerBuildLimits({}).arguments()).toEqual([]);
    expect(
      new DockerBuildLimits({
        WALLET_TOOLS_BUILD_MEMORY_MIB: "2560",
        WALLET_TOOLS_BUILD_CPUS: "1",
      }).arguments(),
    ).toEqual([
      "--resource",
      "memory=2560m",
      "--resource",
      "memory-swap=2560m",
      "--resource",
      "cpu-period=100000",
      "--resource",
      "cpu-quota=100000",
    ]);
    for (const value of ["", "0", "-1", "1.5", "NaN", "Infinity", "9007199254740992"])
      expect(() => new DockerBuildLimits({ WALLET_TOOLS_BUILD_MEMORY_MIB: value })).toThrow();
  });
});

describe("Dockerfile instructions", () => {
  it("reads a continued instruction as Docker does, without the comment lines inside it", () => {
    const source =
      "FROM base AS one\n# A comment.\nRUN first \\\n# a line Docker drops\n    && second \\\n    && third\n\nCOPY a b\n";
    expect(dockerInstructions(source)).toEqual([
      "FROM base AS one",
      "RUN first     && second     && third",
      "COPY a b",
    ]);
    expect(new DockerStageGraph(source).runCommands("one")).toEqual([
      "RUN first     && second     && third",
    ]);
  });

  it("continues after a backslash followed by blanks, and across a line of blanks", () => {
    expect(dockerInstructions("RUN a \\ \t\n    && b\n")).toEqual(["RUN a     && b"]);
    expect(dockerInstructions("RUN a \\\n\n  \t\n    || true\nCOPY x y\n")).toEqual([
      "RUN a     || true",
      "COPY x y",
    ]);
  });

  it("refuses a heredoc, a parser directive and a character other than printable ASCII or a tab", () => {
    expect(() => dockerInstructions("FROM base AS one\nRUN <<EOF\nfalse\ntrue\nEOF\n")).toThrow(
      /a heredoc/u,
    );
    for (const directive of ["# syntax=docker/dockerfile:1", "#escape=`", "# check=skip=all"])
      expect(() => dockerInstructions(`${directive}\nFROM base AS one\n`), directive).toThrow(
        /a parser directive/u,
      );
    expect(() => dockerInstructions("RUN a \\\n\f\n    || true\n")).toThrow(
      /U\+000C on its line 2/u,
    );
    expect(() => dockerInstructions("RUN a \\\n\u00A0\n    || true\n")).toThrow(/U\+00A0/u);
  });

  it("finds a gate only as a whole instruction, blanks outside quotes aside", () => {
    const gates = [
      "RUN --network=none pnpm verify",
      "RUN --network=none pnpm build:matrix:smoke",
      "RUN --network=none node tooling/wasm-catalog.mjs verify /tmp/committed-generated",
    ];
    const source = `FROM base AS one\n${gates.join("\n")}\n`;
    expect(missingInstructions(source, gates)).toEqual([]);
    for (const spaced of ["pnpm   verify", "\\\n    pnpm verify"])
      expect(missingInstructions(source.replace("pnpm verify", spaced), gates), spaced).toEqual([]);
    // V1 to V3: a gate followed by `|| true` holds the gate's text and is not the gate.
    for (const gate of gates)
      expect(missingInstructions(source.replace(gate, `${gate} || true`), gates), gate).toEqual([
        gate,
      ]);
  });
});
