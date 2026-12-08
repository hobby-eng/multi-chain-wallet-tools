import { EvoSDK, WasmSdk, type Identity } from "@dashevo/evo-sdk";
import { PrivateKey as Key, IdentitySigner, DocumentsFacade } from "@dashevo/evo-sdk";
import initWasm from "@dashevo/wasm-sdk";
import * as raw from "@dashevo/wasm-sdk/raw";
export { wallet } from "@dashevo/evo-sdk";
export * from "@dashevo/wasm-sdk";
const loaded = await import("@dashevo/evo-sdk");
import { EvoSDK as ByPath } from "../../../node_modules/@dashevo/evo-sdk/dist/sdk.js";

void [EvoSDK, WasmSdk, Key, IdentitySigner, DocumentsFacade, initWasm, raw, loaded, ByPath];
export type { Identity };
