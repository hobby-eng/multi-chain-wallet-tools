import { assertZcashOrchardLock } from "./verify-zcash-orchard-wasm.mjs";
import { buildOfflineWasm } from "./wasm-build.mjs";

// The lock first: a feature drift that brings the proving circuit, or another orchard, stops the
// build before anything is compiled.
assertZcashOrchardLock();
await buildOfflineWasm("zcash-orchard-wasm", { description: "Zcash Orchard" });
