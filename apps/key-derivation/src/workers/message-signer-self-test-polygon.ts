// Known answers of Polygon message signing, whose EIP-191 bytes are Ethereum's
// (message-signer-self-test-evm.ts).
import { evmPersonalSignSelfTests } from "./message-signer-self-test-evm.js";

const TESTS = evmPersonalSignSelfTests("polygon-eip191", "Polygon");

export const runPolygonMessageSigningSelfTest = TESTS.startup;
export const runPolygonMessageSigningFullSelfTest = TESTS.full;
