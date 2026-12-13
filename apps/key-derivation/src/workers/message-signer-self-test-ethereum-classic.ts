// Known answers of Ethereum Classic message signing, whose EIP-191 bytes are Ethereum's
// (message-signer-self-test-evm.ts).
import { evmPersonalSignSelfTests } from "./message-signer-self-test-evm.js";

const TESTS = evmPersonalSignSelfTests("ethereum-classic-eip191", "Ethereum Classic");

export const runEthereumClassicMessageSigningSelfTest = TESTS.startup;
export const runEthereumClassicMessageSigningFullSelfTest = TESTS.full;
