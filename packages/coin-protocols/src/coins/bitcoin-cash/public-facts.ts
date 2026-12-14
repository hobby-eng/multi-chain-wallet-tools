// Bitcoin Cash's public facts, crypto-free and pure, so that a page reads them without the
// Deriver's profiles: its address and key versions and its message magic, from Bitcoin Cash
// Node's chainparams (v29.2.0, src/chainparams.cpp).

/** Bitcoin Cash kept Bitcoin's base58 versions (P2PKH 0, P2SH 5) and WIF 0x80; CashAddr's prefix. */
export const BITCOIN_CASH_ADDRESS = /* @__PURE__ */ Object.freeze({
  prefix: "bitcoincash",
  p2pkh: 0x00,
  p2sh: 0x05,
  wif: 0x80,
});

/**
 * Bitcoin Cash's testnets (testnet3, testnet4, scalenet and chipnet) share Bitcoin's testnet base58
 * versions and the CashAddr prefix "bchtest"; regtest has the same versions with "bchreg".
 */
export const BITCOIN_CASH_TESTNET_ADDRESS = /* @__PURE__ */ Object.freeze({
  prefix: "bchtest",
  regtestPrefix: "bchreg",
  p2pkh: 0x6f,
  p2sh: 0xc4,
  wif: 0xef,
});

/** Bitcoin Cash kept Bitcoin's signmessage magic (Bitcoin Cash Node, Electron Cash). */
export const BITCOIN_CASH_MESSAGE_MAGIC = "Bitcoin Signed Message:\n";
