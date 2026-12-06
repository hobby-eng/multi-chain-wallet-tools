import { readFileSync } from "node:fs";

export default new Uint8Array(
  readFileSync(
    new URL(
      "../../packages/zcash-orchard-wasm/generated/zcash_orchard_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
);
