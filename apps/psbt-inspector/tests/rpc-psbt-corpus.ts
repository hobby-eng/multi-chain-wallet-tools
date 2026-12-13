// Reads a Bitcoin Core or Dash Core test/functional/data/rpc_psbt.json fixture: every PSBT it names
// is either one Core decodes or one Core refuses.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

interface RpcPsbtFixture {
  readonly invalid: readonly string[];
  readonly invalid_with_msg?: readonly (readonly [string, string])[];
  readonly valid: readonly string[];
  readonly creator: readonly { readonly result: string }[];
  readonly signer: readonly { readonly psbt: string; readonly result: string }[];
  readonly combiner: readonly { readonly combine: readonly string[]; readonly result: string }[];
  readonly finalizer: readonly { readonly finalize: string; readonly result: string }[];
  readonly extractor: readonly { readonly extract: string }[];
}

export type LabelledPsbt = readonly [label: string, base64: string];

export interface RpcPsbtCorpus {
  readonly sha256: string;
  readonly fixture: RpcPsbtFixture;
  /** PSBTs that Core decodes: the valid list and every PSBT of the role tests. */
  readonly accepted: readonly LabelledPsbt[];
  /** PSBTs that Core refuses, with Core's message where the fixture gives one. */
  readonly refused: readonly LabelledPsbt[];
}

export function readRpcPsbtCorpus(file: URL): RpcPsbtCorpus {
  const bytes = readFileSync(file);
  const fixture = JSON.parse(bytes.toString("utf8")) as RpcPsbtFixture;
  const accepted: LabelledPsbt[] = [
    ...fixture.valid.map((psbt, index) => [`valid ${index}`, psbt] as const),
    ...fixture.creator.map(({ result }, index) => [`creator ${index} result`, result] as const),
    ...fixture.signer.flatMap(({ psbt, result }, index) => [
      [`signer ${index} input`, psbt] as const,
      [`signer ${index} result`, result] as const,
    ]),
    ...fixture.combiner.flatMap(({ combine, result }, index) => [
      ...combine.map((psbt, part) => [`combiner ${index} input ${part}`, psbt] as const),
      [`combiner ${index} result`, result] as const,
    ]),
    ...fixture.finalizer.flatMap(({ finalize, result }, index) => [
      [`finalizer ${index} input`, finalize] as const,
      [`finalizer ${index} result`, result] as const,
    ]),
    ...fixture.extractor.map(
      ({ extract }, index) => [`extractor ${index} input`, extract] as const,
    ),
  ];
  const refused: LabelledPsbt[] = [
    ...fixture.invalid.map((psbt, index) => [`invalid ${index}`, psbt] as const),
    ...(fixture.invalid_with_msg ?? []).map(
      ([psbt, message], index) => [`invalid_with_msg ${index} (${message})`, psbt] as const,
    ),
  ];
  return {
    sha256: createHash("sha256").update(bytes).digest("hex"),
    fixture,
    accepted,
    refused,
  };
}
