import { Bip44CoinProfile } from "../bip44-coin-profile.js";

const MODES = [
  { mode: "legacy", variantLabel: "Legacy · BIP44", outputType: "P2PKH", purpose: 44 },
  {
    mode: "nested-segwit",
    variantLabel: "Nested SegWit · BIP49",
    outputType: "P2SH-P2WPKH",
    purpose: 49,
  },
  {
    mode: "native-segwit",
    variantLabel: "Native SegWit · BIP84",
    outputType: "P2WPKH",
    purpose: 84,
  },
] as const;

/**
 * Litecoin's single-key profiles under its coin type 2 (SLIP-44); native SegWit is the default.
 * @help coin-litecoin-legacy
 * @help coin-litecoin-nested-segwit
 * @help coin-litecoin-native-segwit
 */
export const LITECOIN_PROFILES: readonly Bip44CoinProfile[] = Object.freeze(
  MODES.map(
    ({ mode, ...facts }) =>
      new Bip44CoinProfile({
        ...facts,
        adapterId: `litecoin-${mode}`,
        group: "Litecoin",
        coinType: 2,
        branches: "receive-change",
        defaultVariant: facts.purpose === 84,
      }),
  ),
);

export { LITECOIN_ADDRESS } from "./public-facts.js";
