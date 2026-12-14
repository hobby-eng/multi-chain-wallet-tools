// Public Litecoin literals of the Inspector's known answers. The addresses that no publication
// gives are checked by test/oracles/inspector_coins_oracle.py, an independent implementation that
// first reproduces published Base58Check and Bech32 vectors.

/**
 * Litecoin Core's test/functional/data/rpc_psbt.json, valid[5] (v0.21.5.8): no input and one P2SH
 * output of 1,000,000 litoshis, whose Litecoin address the oracle computes.
 */
export const LITECOIN_CORE_PSBT = {
  psbt: "cHNidP8BACoCAAAAAAFAQg8AAAAAABepFG6Rty1Vk+fUOR4v9E6R6YXDFkHwhwAAAAAAAA==",
  value: 1_000_000n,
  address: "MHyo82NTAkh5MrAS1hBjxQ3ARSBZfkhZYB",
} as const;

/** wallet-core's native SegWit address of the private key 0x46 × 32, and its key hash. */
export const LITECOIN_WALLET_CORE = {
  address: "ltc1qhkfq3zahaqkkzx5mjnamwjsfpq2jk7z0tamvsu",
  keyHash: "bd92088bb7e82d611a9b94fbb74a0908152b784f",
} as const;

/** BIP67's 2-of-2 script as Litecoin outputs (the oracle's values). */
export const LITECOIN_BIP67 = {
  p2sh: "MFopd5XPCigDzvsnJxJaTPnjD5a9pBiXfP",
  oldP2sh: "39bgKC7RFbpoCRbtD5KEdkYKtNyhpsNa3Z",
  p2wsh: "ltc1qknwt9mhqpd7hrjrvpqz57zjqk28xlp2h90te6v22en0m3uctnamsj9wyzu",
} as const;

/**
 * Litecoin Core's test/functional/rpc_signmessage.py (v0.21.5.8): a testnet address, its message
 * and its signature, as published.
 */
export const LITECOIN_CORE_MESSAGE = {
  address: "mpLQjfK79b7CCV4VMJWEWAj5Mpx8Up5zxB",
  message: "This is just a test message",
  signature:
    "IGve8AOjIcu+a/nYW1PABSfmp2oQlEqLIOwPgNW5/Y5teggr8S0vy4SMdjL2Viv3iuBZjJbhvyBo0tv5m3H63b8=",
} as const;

/**
 * BIP38's compressed test 2 key (passphrase "Satoshi") encrypted for its Litecoin P2PKH address, which
 * BIP38 hashes into the salt: test/oracles/bip38_oracle.py computes it after reproducing BIP38's
 * own vectors, and the PyPI package bip38 1.5.1 gives the same encrypted key and address.
 */
export const LITECOIN_BIP38 = {
  encrypted: "6PYNABbD98Y6wdjhrTXdVraZhhUAMuGPapUwzZvBxg6YatKHs4F5b15qfZ",
  address: "LbzLsABkLk5MJ7zq98rrhaaToyPEHUJaj1",
  wif: "T3NwwsyoN6yuH9AZw5qvUCVNcZTPckiwqyXodACc6oVGtCTs6wZC",
} as const;
