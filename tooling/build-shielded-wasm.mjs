import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  bindgenStaged,
  compileWasmCrate,
  offlineGlue,
  root,
  wasmModule,
  wasmToolchain,
} from "./wasm-build.mjs";
import { replaceFiles } from "./replace-file.mjs";

const module = wasmModule("dash-shielded-wasm");
const toolchain = wasmToolchain();
const { cargoHome: effectiveCargoHome, rustupHome: effectiveRustupHome } = toolchain;
const generated = resolve(root, "packages/dash-shielded-wasm/generated");

const lockfile = readFileSync(resolve(root, "packages/dash-shielded-wasm/rust/Cargo.lock"), "utf8");
const expectedOrchard =
  "git+https://github.com/dashpay/orchard.git?tag=dashified-0.14.1#38ac9c19a2df7bf3eeadc22ab23053e8fd538828";
if (!lockfile.includes(expectedOrchard)) {
  throw new Error("Cargo.lock does not contain the audited Dash Orchard release and commit.");
}

const compiled = compileWasmCrate(module, toolchain);
await bindgenStaged(module, compiled, toolchain, async (staging, generatedWasm) => {
  for (const privatePrefix of [root, effectiveCargoHome, effectiveRustupHome].filter(Boolean)) {
    if (generatedWasm.includes(Buffer.from(privatePrefix))) {
      throw new Error(
        `Generated Orchard WASM still exposes a private build path: ${privatePrefix}`,
      );
    }
  }
  const gluePath = resolve(staging, "dash_shielded_wasm.js");
  writeFileSync(gluePath, offlineGlue(readFileSync(gluePath, "utf8"), module.label));
  const declarationsPath = resolve(staging, "dash_shielded_wasm.d.ts");
  writeFileSync(
    declarationsPath,
    `/* Generated offline-only wasm-bindgen declarations. */
/**
 * Derives one Dash Orchard account under ZIP 32 from \`seed\` (32 to 252 bytes), for coin type 5
 * (mainnet) or 1 (testnet) and an account below 2^31, and its external addresses at diversifier
 * indexes \`start\` to \`start + count - 1\` (\`count\` 1 to 50). Returns JSON with the official raw
 * encodings in hex: \`spendingKey\`, \`fullViewingKey\`, \`incomingViewingKey\`,
 * \`outgoingViewingKey\` and \`rows\` of \`{ index, rawAddress }\`; Dash's Bech32m display encoding is
 * applied in TypeScript. \`seed\` is overwritten before return, on success or refusal; a refusal is
 * thrown as its text.
 */
export function derive_shielded_json(
  seed: Uint8Array,
  coin_type: number,
  account: number,
  start: number,
  count: number,
): string;

/**
 * Trial-decrypts a Dash Platform DAPI page with a raw FullViewingKey, which has no spending authority.
 * The page is one DAPI page of notes starting at \`start_position\`, its four fields side by side:
 * \`cmx\`, \`nullifiers\`, \`cv_net\` and \`encrypted_notes\`. Returns the JSON of the notes the key
 * finds. The key buffer is overwritten before return, on success or refusal; a refusal is thrown
 * as its text.
 */
export function scan_shielded_batch_json(
  full_viewing_key: Uint8Array,
  start_position: bigint,
  cmx: Uint8Array,
  nullifiers: Uint8Array,
  cv_net: Uint8Array,
  encrypted_notes: Uint8Array,
): string;

/**
 * Scans a Dash Platform DAPI page with a raw IncomingViewingKey: outgoing notes and nullifiers are not available.
 * The page is one DAPI page of notes starting at \`start_position\`, its four fields side by side:
 * \`cmx\`, \`nullifiers\`, \`cv_net\` and \`encrypted_notes\`. Returns the JSON of the notes the key
 * finds. The key buffer is overwritten before return, on success or refusal; a refusal is thrown
 * as its text.
 */
export function scan_shielded_incoming_batch_json(
  incoming_viewing_key: Uint8Array,
  start_position: bigint,
  cmx: Uint8Array,
  nullifiers: Uint8Array,
  cv_net: Uint8Array,
  encrypted_notes: Uint8Array,
): string;

/**
 * Recovers the outgoing notes of a Dash Platform DAPI page with a raw OutgoingViewingKey: balance and spent notes are not available.
 * The page is one DAPI page of notes starting at \`start_position\`, its four fields side by side:
 * \`cmx\`, \`nullifiers\`, \`cv_net\` and \`encrypted_notes\`. Returns the JSON of the notes the key
 * finds. The key buffer is overwritten before return, on success or refusal; a refusal is thrown
 * as its text.
 */
export function scan_shielded_outgoing_batch_json(
  outgoing_viewing_key: Uint8Array,
  start_position: bigint,
  cmx: Uint8Array,
  nullifiers: Uint8Array,
  cv_net: Uint8Array,
  encrypted_notes: Uint8Array,
): string;

/**
 * Checks the canonical raw FullViewingKey encoding, offline; throws the refusal as its text. The
 * buffer is overwritten before return, on success or refusal.
 */
export function validate_full_viewing_key(full_viewing_key: Uint8Array): void;
/**
 * Checks the canonical raw IncomingViewingKey encoding, offline; throws the refusal as its text.
 * The buffer is overwritten before return, on success or refusal.
 */
export function validate_incoming_viewing_key(incoming_viewing_key: Uint8Array): void;
/**
 * Checks the fixed-width raw OutgoingViewingKey encoding: every 32-byte value is one. The buffer is
 * overwritten before return.
 */
export function validate_outgoing_viewing_key(outgoing_viewing_key: Uint8Array): void;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly derive_shielded_json: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
  readonly scan_shielded_batch_json: (a: number, b: number, c: number, d: number, e: bigint, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
  readonly scan_shielded_incoming_batch_json: (a: number, b: number, c: number, d: number, e: bigint, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
  readonly scan_shielded_outgoing_batch_json: (a: number, b: number, c: number, d: number, e: bigint, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
  readonly validate_full_viewing_key: (a: number, b: number, c: number, d: number) => void;
  readonly validate_incoming_viewing_key: (a: number, b: number, c: number, d: number) => void;
  readonly validate_outgoing_viewing_key: (a: number, b: number, c: number, d: number) => void;
  readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
  readonly __wbindgen_export_0: (a: number, b: number) => number;
  readonly __wbindgen_export_1: (a: number, b: number, c: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;
/**
 * Instantiates the module from its bytes or a compiled \`WebAssembly.Module\`, synchronously; the
 * page passes the embedded bytes once before any other call.
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;
`,
  );
  mkdirSync(generated, { recursive: true });
  // The module, its glue and its declarations replace the previous ones together or not at all,
  // through no linked folder (AUD-037-BLD003, AUD-036-BLD001).
  replaceFiles(
    ["dash_shielded_wasm_bg.wasm", "dash_shielded_wasm.js", "dash_shielded_wasm.d.ts"].map(
      (file) => ({ path: resolve(generated, file), data: readFileSync(resolve(staging, file)) }),
    ),
  );
});
console.log("Generated pinned Dash Orchard browser WASM.");
