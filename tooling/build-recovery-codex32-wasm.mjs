import { buildOfflineWasm } from "./wasm-build.mjs";

await buildOfflineWasm("recovery-codex32-wasm", { description: "rust-codex32" });
