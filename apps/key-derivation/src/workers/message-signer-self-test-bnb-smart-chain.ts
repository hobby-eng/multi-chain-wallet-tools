// Known answers of BNB Smart Chain message signing, whose EIP-191 bytes are Ethereum's
// (message-signer-self-test-evm.ts).
import { evmPersonalSignSelfTests } from "./message-signer-self-test-evm.js";

const TESTS = evmPersonalSignSelfTests("bnb-smart-chain-eip191", "BNB Smart Chain");

export const runBnbSmartChainMessageSigningSelfTest = TESTS.startup;
export const runBnbSmartChainMessageSigningFullSelfTest = TESTS.full;
