// Dogecoin's public facts, crypto-free and pure, so that a page reads them without the Deriver's
// profiles: its address and key versions and its message magic, from Dogecoin Core's chainparams
// (v1.14.9, src/chainparams.cpp).

/**
 * Dogecoin's mainnet: P2PKH 30 ("D…"), P2SH 22 ("9…" or "A…"), WIF 158, extended keys dgpv
 * 0x02fac398 and dgub 0x02facafd.
 */
export const DOGECOIN_ADDRESS = /* @__PURE__ */ Object.freeze({
  p2pkh: 30,
  p2sh: 22,
  wif: 158,
  versions: /* @__PURE__ */ Object.freeze({ private: 0x02fac398, public: 0x02facafd }),
});

/**
 * Dogecoin's testnet: P2PKH 113 ("n…"), P2SH 196 ("2…"), WIF 241, Bitcoin's tpub/tprv. Dogecoin's
 * regtest has other versions (P2PKH 111, WIF 239), which the tools here do not offer.
 */
export const DOGECOIN_TESTNET_ADDRESS = /* @__PURE__ */ Object.freeze({
  p2pkh: 113,
  p2sh: 196,
  wif: 241,
});

/** Dogecoin Core's signmessage magic. */
export const DOGECOIN_MESSAGE_MAGIC = "Dogecoin Signed Message:\n";
