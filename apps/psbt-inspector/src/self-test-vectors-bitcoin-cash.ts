// Public Bitcoin Cash literals of the Inspector's known answers. The addresses that no publication
// gives are checked by test/oracles/inspector_coins_oracle.py, an independent implementation that
// first reproduces published Base58Check and CashAddr vectors.

/**
 * Bitcoin Cash Node's test/functional/data/rpc_psbt.json (v29.2.0): valid[0], one input whose UTXO
 * (0x00) is an output of 200,000,000 sat, and two outputs, whose CashAddrs the oracle computes;
 * valid[2], whose input asks for SIGHASH_ALL | SIGHASH_FORKID (0x41); and invalid[1], which puts a
 * whole previous transaction where Bitcoin Cash Node reads one output.
 */
export const BITCOIN_CASH_NODE_PSBTS = {
  valid0:
    "cHNidP8BAHUCAAAAASaBcTce3/KF6Tet7qSze3gADAVmy7OtZGQXE8pCFxv2AAAAAAD+////AtPf9QUAAAAAGXapFNDFmQPFusKGh2DpD9UhpGZap2UgiKwA4fUFAAAAABepFDVF5uM7gyxHBQ8k0+65PJwDlIvHh7MuEwAAAQAiAMLrCwAAAAAZdqkUhc/xCX/Z4Ai7NK9wnGIZeziXikiIrAAAAA==",
  valid0Input: 200_000_000n,
  valid0Fee: 301n,
  valid0Outputs: [
    "bitcoincash:qrgvtxgrckav9p58vr5sl4fp53n94fm9yqx5my8c6a",
    "bitcoincash:pq65tehr8wpjc3c9pujd8m4e8jwq89ytcunrsa46df",
  ],
  valid2:
    "cHNidP8BAHUCAAAAASaBcTce3/KF6Tet7qSze3gADAVmy7OtZGQXE8pCFxv2AAAAAAD+////AtPf9QUAAAAAGXapFNDFmQPFusKGh2DpD9UhpGZap2UgiKwA4fUFAAAAABepFDVF5uM7gyxHBQ8k0+65PJwDlIvHh7MuEwAAAQAiAMLrCwAAAAAZdqkUhc/xCX/Z4Ai7NK9wnGIZeziXikiIrAEDBEEAAAAAAAA=",
  invalid1:
    "cHNidP8BAHUCAAAAASaBcTce3/KF6Tet7qSze3gADAVmy7OtZGQXE8pCFxv2AAAAAAD+////AtPf9QUAAAAAGXapFNDFmQPFusKGh2DpD9UhpGZap2UgiKwA4fUFAAAAABepFDVF5uM7gyxHBQ8k0+65PJwDlIvHh7MuEwAAAQCsAQAAAAABAomjxx6rTSDgNxu7pMxpj6KVyUY6+i45f4UzzLYvlWflAQAAABcWABS+GNFSqbASA52vPafeT1M0nuy5hf////+G+KpDpx3/FEiJOlMKcjfva0YIu7LdLQFx5jrsakiQtAEAAAAXFgAU/j6e8adF6XTZAsQ1WUOryzS9U1P/////AgDC6wsAAAAAGXapFIXP8Ql/2eAIuzSvcJxiGXs4l4pIiKxy/gA=",
} as const;

/** wallet-core's CashAddr of the private key 0x46 × 32, its key hash and its legacy form. */
export const BITCOIN_CASH_WALLET_CORE = {
  address: "bitcoincash:qz7eyzytkl5z6cg6nw20hd62pyyp22mcfuardfd2vn",
  legacy: "1JHMeqKunF2Up6zxnMQGhJu5667BXz98YQ",
  keyHash: "bd92088bb7e82d611a9b94fbb74a0908152b784f",
} as const;

/** BIP67's 2-of-2 script as Bitcoin Cash outputs (the oracle's values). */
export const BITCOIN_CASH_BIP67 = {
  p2sh: "bitcoincash:ppttar4f8yf0xa592s4z4pj22cq03zn82sqt8glpum",
  legacy: "39bgKC7RFbpoCRbtD5KEdkYKtNyhpsNa3Z",
  testnetP2sh: "bchtest:ppttar4f8yf0xa592s4z4pj22cq03zn82syer0akm8",
} as const;

/**
 * Electron Cash's electroncash/tests/test_bitcoin.py: a signature that proves the CashAddr and the
 * legacy form of its key alike.
 */
export const ELECTRON_CASH_MESSAGE = {
  cashAddr: "bitcoincash:qqehccy89v7ftlfgr9v0zvhjzyy7eatdkqt05lt3nw",
  legacy: "15hETetDmcXm1mM4sEf7U2KXC9hDHFMSzz",
  message: "Chancellor on brink of second bailout for banks",
  signature:
    "H/9jMOnj4MFbH3d7t4yCQ9i7DgZU/VZ278w3+ySv2F4yIsdqjsc5ng3kmN8OZAThgyfCZOQxZCWza9V5XzlVY0Y=",
} as const;

/**
 * BIP38's compressed test 2 (passphrase "Satoshi") as a Bitcoin Cash key: its legacy address is
 * Bitcoin's, so BIP38's own encrypted key serves, and the address is also shown in CashAddr.
 * test/oracles/bip38_oracle.py reproduces it, and the PyPI package bip38 1.5.1 gives the same.
 */
export const BITCOIN_CASH_BIP38 = {
  encrypted: "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
  address: "bitcoincash:qzm7wt4hmgqcccs7x9ppx2zgjtpg435dzvjhl7zzgd",
  legacy: "1HmPbwsvG5qJ3KJfxzsZRZWhbm1xBMuS8B",
  wif: "KwYgW8gcxj1JWJXhPSu4Fqwzfhp5Yfi42mdYmMa4XqK7NJxXUSK7",
} as const;
