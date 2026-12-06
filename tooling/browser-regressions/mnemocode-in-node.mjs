import { readFileSync } from "node:fs";

/**
 * MnemoCode's own WebAssembly, the Multi-Chain Deriver's vendored profile, in this Node process: to
 * make the files that a page is given and to read back those it saves.
 */
export async function mnemoCodeInNode() {
  const base = new URL(
    "../../packages/recovery-mnemocode-wasm/generated/multi-chain/key-derivation/",
    import.meta.url,
  );
  const glue = await import(new URL("mnemocode.js", base).href);
  glue.initSync({ module: new WebAssembly.Module(readFileSync(new URL("mnemocode.wasm", base))) });
  return glue;
}
