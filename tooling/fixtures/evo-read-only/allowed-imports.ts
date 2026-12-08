import { EvoSDK, StateTransition, type Identity } from "@dashevo/evo-sdk";
import { IdentityCreateTransition as CreateTransition } from "@dashevo/evo-sdk";
import type { PrivateKey } from "@dashevo/evo-sdk";
import type * as WasmTypes from "@dashevo/wasm-sdk";
export type { IdentitySigner } from "@dashevo/evo-sdk";

declare const sdk: EvoSDK;
declare const bytes: Uint8Array;
StateTransition.fromBytes(bytes);
CreateTransition.fromStateTransition(StateTransition.fromBytes(bytes));
await sdk.decisionProposals.multipleChoice.masternodeVote("public-pro-tx-hash", "public-proposal");
export type { Identity, PrivateKey, WasmTypes };
