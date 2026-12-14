import { Bip44CoinProfile } from "../bip44-coin-profile.js";

/** Dogecoin's one single-key profile, P2PKH under its coin type 3 (SLIP-44). */
export const DOGECOIN_PROFILES = Bip44CoinProfile.single({
  adapterId: "dogecoin",
  group: "Dogecoin",
  variantLabel: "BIP44",
  coinType: 3,
  branches: "receive-change",
  outputType: "P2PKH",
});

export { DOGECOIN_ADDRESS } from "./public-facts.js";
