// Known answers of Avalanche C-Chain message signing, whose EIP-191 bytes are Ethereum's
// (message-signer-self-test-evm.ts).
import { evmPersonalSignSelfTests } from "./message-signer-self-test-evm.js";

const TESTS = evmPersonalSignSelfTests("avalanche-eip191", "Avalanche C-Chain");

export const runAvalancheMessageSigningSelfTest = TESTS.startup;
export const runAvalancheMessageSigningFullSelfTest = TESTS.full;
