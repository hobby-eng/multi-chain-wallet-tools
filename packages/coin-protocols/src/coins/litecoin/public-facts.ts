// Litecoin's public facts, crypto-free and pure, so that a page reads them without the Deriver's
// profiles: its address and key versions and its message magic, from Litecoin Core's chainparams
// (v0.21.5.8, src/chainparams.cpp).

/**
 * Litecoin's mainnet: P2PKH 48 ("L…"), P2SH 50 ("M…"), the old P2SH version 5 ("3…") that early
 * wallets showed for the same scripts, WIF 176, Bitcoin's xpub/xprv, Bech32 "ltc".
 */
export const LITECOIN_ADDRESS = /* @__PURE__ */ Object.freeze({
  p2pkh: 48,
  p2sh: 50,
  oldP2sh: 5,
  bech32Hrp: "ltc",
  wif: 176,
});

/**
 * Litecoin's testnet: P2PKH 111, P2SH 58 ("Q…"), the old P2SH version 196 ("2…"), WIF 239,
 * Bitcoin's tpub/tprv, Bech32 "tltc". Regtest shares these versions with Bech32 "rltc".
 */
export const LITECOIN_TESTNET_ADDRESS = /* @__PURE__ */ Object.freeze({
  p2pkh: 111,
  p2sh: 58,
  oldP2sh: 196,
  bech32Hrp: "tltc",
  regtestBech32Hrp: "rltc",
  wif: 239,
});

/** Litecoin Core's signmessage magic. */
export const LITECOIN_MESSAGE_MAGIC = "Litecoin Signed Message:\n";
