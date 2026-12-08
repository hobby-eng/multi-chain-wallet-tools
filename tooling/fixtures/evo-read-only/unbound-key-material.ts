declare const sdk: any;
declare const options: any;
function signWith({ signMessage }: any) {
  return signMessage(options, options);
}
signWith(sdk.wasm.constructor);
let assigned: any;
assigned = sdk.wasm.constructor.keyPairFromWif;
assigned(options);
for (const { generateKeyPair } of [sdk.wasm.constructor]) generateKeyPair(options);
let deriveKeyFromSeedPhrase: any;
({ deriveKeyFromSeedPhrase } = sdk.wasm.constructor);
deriveKeyFromSeedPhrase(options);
let eraser: any;
eraser = sdk.documents.erase;
eraser(options);
mnemonicToSeed(options);
import { validateMnemonic } from "@scure/bip39";
function check(validateMnemonic: any) {
  return validateMnemonic(options);
}
void check;
declare function pick(value: any): any;
function generateMnemonic(): string {
  return "public input";
}
generateMnemonic = pick(sdk.wasm.constructor);
generateMnemonic(options);
