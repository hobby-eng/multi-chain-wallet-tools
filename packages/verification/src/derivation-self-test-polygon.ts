import { POLYGON_COIN_ADAPTERS } from "@ckd/coins/adapters/polygon.js";
import { polygonDerivation } from "@ckd/coins/polygon/index.js";
import { singleKeyCoinSelfTest } from "./single-key-coin-self-test.js";

// The first address of the public phrase "abandon … about" at Ethereum's m/44'/60'/0'/0/0, the
// MetaMask address every EVM coin shares, and the account key m/44'/60'/0', which
// test/oracles/bip32_oracle.py recomputes independently (Injective's account key too).

/** Polygon's worker vectors, for every edition and selective build that has it. */
export const runPolygonDerivationSelfTest = singleKeyCoinSelfTest({
  group: "Polygon",
  adapters: POLYGON_COIN_ADAPTERS,
  derivation: polygonDerivation,
  vectors: [
    {
      adapterId: "polygon",
      path: "m/44'/60'/0'/0/0",
      address: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
      accountXpub:
        "xpub6DCoCpSuQZB2jawqnGMEPS63ePKWkwWPH4TU45Q7LPXWuNd8TMtVxRrgjtEshuqpK3mdhaWHPFsBngh5GFZaM6si3yZdUsT8ddYM3PwnATt",
    },
  ],
});
