import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildOfflineWasm, root } from "./wasm-build.mjs";

const lockfile = readFileSync(resolve(root, "packages/dash-shielded-wasm/rust/Cargo.lock"), "utf8");
const expectedOrchard =
  "git+https://github.com/dashpay/orchard.git?tag=dashified-0.14.1#38ac9c19a2df7bf3eeadc22ab23053e8fd538828";
if (!lockfile.includes(expectedOrchard)) {
  throw new Error("Cargo.lock does not contain the audited Dash Orchard release and commit.");
}

// The declarations come from wasm-bindgen like every other module's, documented by the Rust doc
// comments of the exported functions; a hand-written copy drifted from the module (AUD-040-API002).
await buildOfflineWasm("dash-shielded-wasm", {
  description: "Dash Orchard",
  inspect(stagedWasm, { cargoHome, rustupHome }) {
    for (const privatePrefix of [root, cargoHome, rustupHome].filter(Boolean)) {
      if (stagedWasm.includes(Buffer.from(privatePrefix))) {
        throw new Error(
          `Generated Orchard WASM still exposes a private build path: ${privatePrefix}`,
        );
      }
    }
  },
});
