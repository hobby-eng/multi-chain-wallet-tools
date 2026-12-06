import { buildOfflineWasm } from "./wasm-build.mjs";

await buildOfflineWasm("recovery-envelope-wasm", {
  wasiHeaders: true,
  description: "Blockchain Commons envelope",
});
