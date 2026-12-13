import { BNB_SMART_CHAIN_COIN_ADAPTERS } from "@ckd/coins/adapters/bnb-smart-chain.js";
import { bnbSmartChainDerivation } from "@ckd/coins/bnb-smart-chain/index.js";
import { singleKeyCoinSelfTest } from "./single-key-coin-self-test.js";

// The first address of the public phrase "abandon … about" at Ethereum's m/44'/60'/0'/0/0, the
// MetaMask address every EVM coin shares, and the account key m/44'/60'/0', which
// test/oracles/bip32_oracle.py recomputes independently (Injective's account key too).

/** BNB Smart Chain's worker vectors, for every edition and selective build that has it. */
export const runBnbSmartChainDerivationSelfTest = singleKeyCoinSelfTest({
  group: "BNB Smart Chain",
  adapters: BNB_SMART_CHAIN_COIN_ADAPTERS,
  derivation: bnbSmartChainDerivation,
  vectors: [
    {
      adapterId: "bnb-smart-chain",
      path: "m/44'/60'/0'/0/0",
      address: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
      accountXpub:
        "xpub6DCoCpSuQZB2jawqnGMEPS63ePKWkwWPH4TU45Q7LPXWuNd8TMtVxRrgjtEshuqpK3mdhaWHPFsBngh5GFZaM6si3yZdUsT8ddYM3PwnATt",
    },
  ],
});
