// The documents state what the code does (AUD-036-DOC002): the Inspector's coins, the EVM networks,
// the Network Worker's operations, the MnemoCode version and record, and MHFE's lack of a QR route.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PSBT_INSPECTOR_COIN_IDS } from "./psbt-inspector-coins.mjs";
import EVM_NETWORKS from "../packages/public-data-providers/src/evm-networks.json" with { type: "json" };

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("the documented capabilities", () => {
  it("list the Inspector's coins in BUILD_MODULES", () => {
    const section = read("docs/BUILD_MODULES.md").split("## PSBT Inspector")[1] ?? "";
    const line = section.split("\n").find((text) => text.startsWith("Coins:")) ?? "";
    expect([...line.matchAll(/`([a-z-]+)`/gu)].map(([, id]) => id)).toEqual([
      ...PSBT_INSPECTOR_COIN_IDS,
    ]);
  });

  it("name no EVM network the table leaves out", () => {
    expect(Object.keys(EVM_NETWORKS)).not.toContain("hyperevm");
    expect(read("apps/key-derivation/README.md")).not.toMatch(/HyperEVM/u);
  });

  it("count the Network Worker's operations", () => {
    const protocol = readdirSync(new URL("../packages/network-boundary/src/", import.meta.url))
      .filter((file) => file.endsWith(".ts"))
      .map((file) => read(`packages/network-boundary/src/${file}`))
      .join("\n");
    const operations = new Set(
      [...protocol.matchAll(/operation: "([a-z][a-z0-9.-]*)"/gu)].map(([, name]) => name),
    );
    const notes = read("docs/releases/v0.2.0.md");
    expect(notes).toContain(`(${operations.size} operations in all)`);
  });

  it("give the Dash edition's README the vendored MnemoCode version and MHFE's routes", () => {
    const version = /\*\*MnemoCode (\d+\.\d+\.\d+)\*\*/u.exec(read("README.md"))?.[1];
    const dash = read("docs/distributions/dash-community/README.md");
    expect(dash).toContain(`**MnemoCode ${version}**`);
    expect(dash).toContain("MNC1, or MNC2 with repair words");
    expect(dash).not.toMatch(/QR transfer, cancellation/u);
  });
});
