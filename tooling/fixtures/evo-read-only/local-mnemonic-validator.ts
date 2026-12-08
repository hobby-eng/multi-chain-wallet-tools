import { validateMnemonic as validateBip39Mnemonic } from "@scure/bip39";
import { mnemonicToSeed } from "@ckd/core/bip39.js";

function validateMnemonic(value: string): boolean {
  return value.length > 0;
}
const signMessage = (text: string): string => text;

validateMnemonic("public input");
validateBip39Mnemonic("public input", []);
mnemonicToSeed("public input", "");
signMessage("public input");
