// Every coin of an Inspector build has an operation there (AUD-041-BLD001): the build refuses a
// named coin that none of its features serves and leaves such a default coin out, and the
// Script/descriptor panel offers only the coins its decoders serve, each of which decodes an input.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, getToolBuild, parseBuildProfile } from "./build-profiles.mjs";
import { applyPsbtCompositionTemplate } from "./psbt-inspector-composition.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";
import { ScriptDecoder } from "../apps/psbt-inspector/src/script-decoder.ts";

const OP_1 = "OP_1";
const INSPECTOR_TEMPLATE = readFileSync(
  new URL("../apps/psbt-inspector/src/index.html", import.meta.url),
  "utf8",
);

/** The arguments of a Multi-Chain Inspector build of `coins` (all when empty) and `features`. */
function buildArguments(coins, features) {
  const args = ["--profile", "multi-chain", "--features", features];
  return coins === "" ? args : [...args, "--coins", coins];
}

/** A Multi-Chain Inspector build of `coins` and `features`, composed as its builder does. */
function inspectorBuild(coins, features) {
  const args = buildArguments(coins, features);
  const profile = parseBuildProfile(args);
  const selection = parseToolFeatureOptions("psbt-inspector", profile, args);
  const tool = getToolBuild(profile, "psbt-inspector");
  const page = applyProfileTemplate(INSPECTOR_TEMPLATE, profile, tool, selection);
  return { selection, page: applyPsbtCompositionTemplate(page, selection) };
}

/** The coin ids that the page's select `id` offers. */
function menu(page, id) {
  const select = new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`, "u").exec(page);
  expect(select, id).not.toBeNull();
  return [...select[1].matchAll(/value="([^"]+)"/gu)].map((match) => match[1]);
}

/**
 * The ASM of `text` decoded for `chain` by the decoders of `selection`, as the panel runs them. Each
 * input here is the one opcode 0x51, which every node's decodescript writes 1 and the page OP_1
 * (apps/psbt-inspector/tests/upstream/node-opcode-names.json, script-opcodes.test.ts).
 */
function decodedAsm(selection, text, chain) {
  const decoder = new ScriptDecoder({
    script: selection.has("script-decoder"),
    descriptor: selection.has("descriptor-decoder"),
  });
  const result = decoder.decode(text, {
    chain,
    network: "mainnet",
    role: "spending",
    branch: "0",
    wildcardIndex: "0",
  });
  return result.kind === "script" ? result.value.asm : result.value.compiledOutput?.asm;
}

describe("an Inspector build holds no coin without an operation (AUD-041-BLD001)", () => {
  it.each(["descriptor-decoder", "multisig-wallet"])(
    "refuses Bitcoin and Dogecoin with %s alone, and says what to change",
    (features) => {
      expect(() => inspectorBuild("bitcoin,dogecoin", features)).toThrow(
        "No selected PSBT Inspector feature serves dogecoin: add one that does, such as psbt-decoder or script-decoder, or leave it out with --exclude-coins.",
      );
    },
  );

  it("leaves Dogecoin out of a descriptor-only build of the edition's coins", () => {
    const { selection, page } = inspectorBuild("", "descriptor-decoder");
    const coins = ["bitcoin", "bitcoin-cash", "dash", "litecoin"];
    expect(selection.coins).toEqual(coins);
    expect(menu(page, "script-chain")).toEqual(coins);
    for (const chain of coins) expect(decodedAsm(selection, "raw(51)", chain), chain).toBe(OP_1);
  });
});

describe("the decoder panel offers the coins its decoders serve (AUD-041-BLD001)", () => {
  it("offers Bitcoin alone in a descriptor-only build of Bitcoin", () => {
    const { selection, page } = inspectorBuild("bitcoin", "descriptor-decoder");
    expect(menu(page, "script-chain")).toEqual(["bitcoin"]);
    expect(decodedAsm(selection, "raw(51)", "bitcoin")).toBe(OP_1);
  });

  it("keeps Dogecoin for the PSBT decoder but not for a descriptor-only decoder panel", () => {
    const { selection, page } = inspectorBuild(
      "bitcoin,dogecoin",
      "psbt-decoder,descriptor-decoder",
    );
    expect(menu(page, "psbt-chain")).toEqual(["bitcoin", "dogecoin"]);
    expect(menu(page, "script-chain")).toEqual(["bitcoin"]);
    expect(decodedAsm(selection, "raw(51)", "bitcoin")).toBe(OP_1);
    // What Dogecoin would meet in that panel: no descriptors, and no raw Script decoder.
    expect(() => decodedAsm(selection, "raw(51)", "dogecoin")).toThrow(
      "Dogecoin has no output descriptors; decode its Script hex instead.",
    );
    expect(() => decodedAsm(selection, "51", "dogecoin")).toThrow(
      "Raw Script decoding is not included in this build.",
    );
  });

  it.each([
    ["raw Script only", "script-decoder"],
    ["raw Script and descriptors", "script-decoder,descriptor-decoder"],
  ])("offers every coin of a build that decodes %s", (_, features) => {
    const { selection, page } = inspectorBuild("bitcoin,dogecoin", features);
    expect(menu(page, "script-chain")).toEqual(["bitcoin", "dogecoin"]);
    for (const chain of ["bitcoin", "dogecoin"])
      expect(decodedAsm(selection, "51", chain), chain).toBe(OP_1);
    if (selection.has("descriptor-decoder"))
      expect(decodedAsm(selection, "raw(51)", "bitcoin")).toBe(OP_1);
  });

  it("names only the coins with descriptors in the panel's descriptor text", () => {
    const { page } = inspectorBuild("dash,dogecoin", "psbt-decoder,descriptor-decoder");
    expect(menu(page, "script-chain")).toEqual(["dash"]);
    expect(page).toContain("<p>Inspect a supported legacy Dash output descriptor/Miniscript.</p>");
    expect(page).not.toContain("Dogecoin output descriptor");
  });

  it("names in the build's summary only the coins that the listed workflows serve", () => {
    const { page } = inspectorBuild("bitcoin,dogecoin", "descriptor-decoder,policy-builder");
    expect(page).toContain(
      "This build inspects Bitcoin descriptors and makes multisig policies. It never signs",
    );
  });
});
