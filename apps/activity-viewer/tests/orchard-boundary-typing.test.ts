// What the Orchard boundary lets the page know of its fields while a person types, what crosses when
// a lookup starts, and how it screens a lookup's whole text before any key opens.
import { afterEach, describe, expect, it } from "vitest";
import { BITCOIN_LOOKUP_FORM } from "../src/bitcoin-lookup-form.js";
import { ORCHARD_VALUE_KEPT, scopeText } from "../src/orchard-boundary-client.js";
import {
  boundary,
  closeBoundaries,
  fixture,
  HEX_PRIVATE_KEY,
  holdsPartOf,
  keyRuns,
  LEGAL_WINNER,
  PUBLIC_DASH_TYPES,
  transcript,
  view,
  WIF_COMPRESSED,
  WIF_UNCOMPRESSED,
  wrapped,
} from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

describe("what the page knows of the fields while a person types", () => {
  it("keeps every value of the advanced Orchard type, an OVK's 64 hex included", async () => {
    const ovk = fixture.senderOutgoingViewingKey!;
    const loop = boundary();
    loop.client.selectDashType("orchard", "mainnet");
    // The Advanced type is chosen before a key is typed: the boundary has it by then.
    await loop.client.settle();
    loop.type("single", ovk);
    await loop.client.settle();
    expect(loop.client.singleSummary()).toEqual({ kind: "orchard", shape: "32-byte" });
    expect((await loop.client.prepare("mainnet", "none", "single")).single).toEqual({
      kind: "orchard",
      shape: "32-byte",
    });
    // Leaving that type, by the page's choice or by a page that only pretends to, empties the
    // fields: what was typed as a key is never checked as a public value.
    loop.client.selectDashType("auto", "mainnet");
    await loop.client.settle();
    expect(loop.client.singleSummary()).toBeNull();
    expect(transcript(loop.messages)).not.toContain(ovk);
  });

  it("lets no value cross while a secret is typed one character at a time, or edited", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const ovk = fixture.senderOutgoingViewingKey!;
    const secrets = [HEX_PRIVATE_KEY, WIF_COMPRESSED, WIF_UNCOMPRESSED, fvk, ovk];
    for (const dashType of PUBLIC_DASH_TYPES) {
      const loop = boundary();
      loop.client.selectDashType(dashType, "mainnet");
      for (const secret of secrets) {
        for (let length = 1; length <= secret.length; length += 1)
          loop.type("single", secret.slice(0, length));
        // Backspace, one character at a time, down to the first character.
        for (let length = secret.length - 1; length >= 1; length -= 1)
          loop.type("single", secret.slice(0, length));
        await loop.client.settle();
      }
      const text = transcript(loop.messages);
      for (const secret of secrets) expect(holdsPartOf(text, secret)).toBe(false);
      // Each field event carries a kind, never a value.
      for (const message of loop.messages as Array<{ type?: string; single?: object | null }>)
        if (message.type === "input" && message.single)
          expect(Object.keys(message.single)).not.toContain("value");
    }
  });

  it("names an Identity lookup's kind while it is typed, not its value", async () => {
    const loop = boundary();
    loop.client.selectDashType("identity", "mainnet");
    for (const [value, lookup] of [
      ["alice.dash", "dpns-name"],
      ["5a7bd0c4d7c3c7d5e1f2a3b4c5d6e7f8091a2b3c", "public-key-hash"],
      ["0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798", "ecdsa-public-key"],
    ] as const) {
      loop.type("single", value);
      await loop.client.settle();
      expect(loop.client.singleSummary()).toEqual({ kind: "public", lookup });
      expect(transcript(loop.messages)).not.toContain(value);
    }
  });
});

describe("what crosses when a lookup starts", () => {
  it("finds the fixture's note while no port message carries a typed key", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const ovk = fixture.senderOutgoingViewingKey!;
    const loop = boundary();
    loop.client.selectDashType("auto", "testnet");
    loop.type("single", fvk);
    loop.type("batch", `yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt\n${fvk}\norchard-ovk:${ovk}`);
    await loop.client.settle();
    // While a person types, the page knows kinds and shapes only.
    expect(loop.client.singleSummary()).toEqual({ kind: "orchard", shape: "full" });
    expect(loop.client.batchSummary()).toEqual({ lines: 3, orchard: true });
    expect(transcript(loop.messages)).not.toContain("yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt");
    // A lookup's start brings the screened scope's values: the public line, the kept ones' shape.
    const batch = await loop.client.prepare("testnet", "none", "batch");
    expect(batch.single).toBeNull();
    expect(batch.batch).toEqual([
      { kind: "public", value: "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt", id: "query-1", line: 1 },
      { kind: "orchard", shape: "full", id: "query-2", line: 2 },
      { kind: "orchard", shape: "other", id: "query-3", line: 3 },
    ]);
    expect(() => scopeText(batch, "batch")).toThrow(ORCHARD_VALUE_KEPT);

    const single = await loop.client.prepare("testnet", "detected", "single");
    expect(single).toMatchObject({ prepared: ["single"], batch: [] });
    const progress = view();
    await loop.client.scanSingle("testnet", progress);
    const snapshot = progress.renderShielded.mock.calls.at(-1)![0];
    expect(snapshot).toMatchObject({ complete: true, keyKind: "full", balance: 200_000_000_000n });
    expect(snapshot.records[0]).toMatchObject({ cmx: fixture.cmx, position: 0n });
    expect(loop.fetched[0]).toBe(0n);

    const text = transcript(loop.messages);
    for (const key of [fvk, ovk]) expect(text).not.toContain(key);
    // What crosses: the public pool page out, and the found note's public result back.
    expect(text).toContain(fixture.encryptedNote);
    expect(text).toContain(fixture.expected.value);
    // A network request names a network, a pool position and a count, nothing else.
    const requests = loop.messages.filter(
      (message) => (message as { type?: string }).type === "invoke",
    );
    expect(requests.length).toBeGreaterThan(0);
    for (const message of requests)
      expect(
        Object.keys((message as { request: { payload: object } }).request.payload).sort(),
      ).toEqual(["count", "network", "startPosition"]);
  });

  it("lets no viewing key in an inexact form cross, under any public type or coin", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const ovk = fixture.senderOutgoingViewingKey!;
    const inexact = [
      `"${fvk}"`,
      `${fvk},`,
      fvk.slice(0, -1),
      `X${fvk}`,
      `${fvk}${fvk}`,
      ovk,
      fvk.slice(0, 96),
    ];
    const loop = boundary({ single: "", batch: "" }, [BITCOIN_LOOKUP_FORM]);
    for (const select of [
      () => loop.client.selectDashType("auto", "testnet"),
      () => loop.client.selectDashType("identity", "testnet"),
      () => loop.client.selectCoin("bitcoin", "mainnet"),
    ]) {
      select();
      for (const value of inexact) {
        loop.type("single", value);
        await loop.client.settle();
        expect(loop.client.singleSummary()?.kind).toBe("refused");
        // At Load, either the screen refuses the value as private material or it is refused.
        const single = await loop.client.prepare("testnet", "none", "single").catch(() => null);
        if (single !== null) expect(single.single?.kind).toBe("refused");
      }
      loop.type("batch", inexact.join("\n"));
      await expect(loop.client.prepare("testnet", "none", "batch")).rejects.toMatchObject({
        name: "PrivateMaterialError",
      });
    }
    const text = transcript(loop.messages);
    for (const run of keyRuns()) expect(text).not.toContain(run);
  });

  it("reads the fields as the selected coin's public input, which alone crosses at Load", async () => {
    const loop = boundary({ single: "", batch: "" }, [BITCOIN_LOOKUP_FORM]);
    loop.client.selectCoin("bitcoin", "mainnet");
    loop.type("batch", "1BoatSLRHtKNngkdXEeobR76b53LETtpyT\nyRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt");
    await loop.client.settle();
    expect(loop.client.batchSummary()).toEqual({ lines: 2, orchard: false });
    expect(transcript(loop.messages)).not.toContain("1BoatSLRHtKNngkdXEeobR76b53LETtpyT");
    const batch = await loop.client.prepare("mainnet", "none", "batch");
    expect(batch.batch).toEqual([
      { kind: "public", value: "1BoatSLRHtKNngkdXEeobR76b53LETtpyT", id: "query-1", line: 1 },
      {
        kind: "refused",
        message: "Invalid Bitcoin mainnet address or checksum.",
        privateMaterial: false,
        id: "query-2",
        line: 2,
      },
    ]);
    expect(() => scopeText(batch, "batch")).toThrow("Invalid Bitcoin mainnet address or checksum.");
    expect(transcript(loop.messages)).not.toContain("yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt");
  });

  it("refuses a batch over its line limit before it opens a key or lets a value cross", async () => {
    const loop = boundary({ single: "", batch: "" }, [BITCOIN_LOOKUP_FORM]);
    loop.client.selectCoin("bitcoin", "mainnet");
    loop.type("batch", Array.from({ length: 101 }, (_, at) => `name-${at}`).join("\n"));
    await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toThrow(
      "A batch takes at most 100 distinct lines.",
    );
  });
});

describe("the screen of a lookup's whole text", () => {
  it.each(PUBLIC_DASH_TYPES)(
    "refuses at Load, under the %s type, a secret typed or pasted whole, and erases it",
    async (dashType) => {
      const fvk = fixture.recipientFullViewingKey!;
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const secret of [HEX_PRIVATE_KEY, WIF_COMPRESSED, WIF_UNCOMPRESSED]) {
        loop.type("single", secret);
        await expect(loop.client.prepare("mainnet", "none", "single")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.single).toBe("");
        loop.type("batch", `XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5\n${secret}`);
        await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.batch).toBe("");
      }
      const transcriptText = transcript(loop.messages);
      for (const secret of [HEX_PRIVATE_KEY, WIF_COMPRESSED, WIF_UNCOMPRESSED, fvk])
        expect(holdsPartOf(transcriptText, secret)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "refuses at Load, under the %s type, a viewing key wrapped at 16 to 80 characters a line",
    async (dashType) => {
      const fvk = fixture.recipientFullViewingKey!;
      const ovk = fixture.senderOutgoingViewingKey!;
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "testnet");
      for (let width = 16; width <= 80; width += 1)
        for (const key of [fvk, ovk]) {
          loop.type("batch", wrapped(key, width));
          await loop.client.settle();
          await expect(loop.client.prepare("testnet", "none", "batch")).rejects.toMatchObject({
            name: "PrivateMaterialError",
          });
          expect(text.batch).toBe("");
        }
      const transcriptText = transcript(loop.messages);
      for (const key of [fvk, ovk]) expect(holdsPartOf(transcriptText, key)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "refuses at Load, under the %s type, a phrase one word per line or three hyphen-joined",
    async (dashType) => {
      const words = LEGAL_WINNER.split(" ");
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      const threes = Array.from({ length: 4 }, (_, at) =>
        words.slice(at * 3, at * 3 + 3).join("-"),
      );
      for (const batch of [words.join("\n"), threes.join("\n")]) {
        loop.type("batch", batch);
        await loop.client.settle();
        expect(loop.client.batchSummary().lines).toBeGreaterThan(0);
        await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.batch).toBe("");
      }
      const transcriptText = transcript(loop.messages);
      for (const word of ["sausage", "yellow", "useful"])
        expect(transcriptText).not.toContain(word);
    },
  );

  it("refuses and erases a coin batch whose raw text holds a phrase, repeated words included", async () => {
    // The phrase one word per line: its distinct lines alone hold no run of twelve words.
    const text = { single: "", batch: "" };
    const loop = boundary(text, [BITCOIN_LOOKUP_FORM]);
    loop.client.selectCoin("bitcoin", "mainnet");
    loop.type("batch", LEGAL_WINNER.replaceAll(" ", "\n"));
    await expect(loop.client.lookupText("mainnet", "batch")).rejects.toMatchObject({
      name: "PrivateMaterialError",
    });
    expect(text.batch).toBe("");
  });

  it("refuses the whole batch for private material and erases the boundary's fields", async () => {
    const text = { single: "", batch: "" };
    const loop = boundary(text);
    loop.type("batch", [...Array.from({ length: 11 }, () => "abandon"), "about"].join("\n"));
    await loop.client.settle();
    await expect(loop.client.prepare("testnet", "detected", "batch")).rejects.toMatchObject({
      name: "PrivateMaterialError",
    });
    expect(text.batch).toBe("");
  });
});
