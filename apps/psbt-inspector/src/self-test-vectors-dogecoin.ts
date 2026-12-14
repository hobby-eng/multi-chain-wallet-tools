// Dogecoin literals of the Inspector's known answers. Dogecoin Core has no PSBT commands and
// publishes no PSBT vector, so the PSBT here is built from public data and checked, with the
// addresses no publication gives, by test/oracles/inspector_coins_oracle.py, an independent
// implementation that first reproduces published Base58Check vectors.

/**
 * A previous transaction with one P2PKH output of 5 DOGE to wallet-core's key hash, spent by an
 * unsigned transaction paying 4.99 DOGE to the same key hash: a fee of 1,000,000 koinu.
 */
export const DOGECOIN_PSBT = {
  psbt: "cHNidP8BAFUBAAAAAbj95gF4e9jJWqAuRbJJWbJHl2nR4HWHsehTVdevvMTBAAAAAAD/////AcAivh0AAAAAGXapFL2SCIu36C1hGpuU+7dKCQgVK3hPiKwAAAAAAAEAVQEAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////AP////8BAGXNHQAAAAAZdqkUvZIIi7foLWEam5T7t0oJCBUreE+IrAAAAAAAAA==",
  transactionId: "6e847b503748d67e40edb65319d5eee6ec0fcd15003dbbb20491f698e2600df6",
  fee: 1_000_000n,
} as const;

/** wallet-core's address of the private key 0x46 × 32, the output's address above. */
export const DOGECOIN_WALLET_CORE_ADDRESS = "DNRTC6GZ5evmM7BZWwPqF54fyDqUqULMyu";

/** BIP67's 2-of-2 script as Dogecoin P2SH outputs (the oracle's values). */
export const DOGECOIN_BIP67 = {
  p2sh: "9zLw43BKKfhh6nyMdCyestAhaxMjqXLwtA",
  testnetP2sh: "2N19tNw3Ss4L9QDERtCw7FhXb6jBsYmeXNu",
} as const;

/** bitcoinjs-message's test/fixtures.json: the key 1's compressed Dogecoin signature. */
export const BITCOINJS_DOGECOIN_MESSAGE = {
  address: "DFpN6QqFfUm3gKNaxN6tNcab1FArL9cZLE",
  message: "vires is numeris",
  signature:
    "H6k+dZwJ8oOei3PCSpdj603fDvhlhQ+sqaFNIDvo/bI+Xh6zyIKGzZpyud6YhZ1a5mcrwMVtTWL+VXq/hC5Zj7s=",
} as const;

/**
 * BIP38's compressed test 2 key (passphrase "Satoshi") encrypted for its Dogecoin P2PKH address, which
 * BIP38 hashes into the salt: test/oracles/bip38_oracle.py computes it after reproducing BIP38's
 * own vectors, and the PyPI package bip38 1.5.1 gives the same encrypted key and address.
 */
export const DOGECOIN_BIP38 = {
  encrypted: "6PYUoqMrNQVh8ygWbpX2jGNXndP2MBgN4E2XY9iCaaRdLAPBghH5vop7CK",
  address: "DMuV9CpZZVjaaKVGhas7yKgJUtkFTBco7J",
  wif: "QNwbeyVcDLVRjpvjyijr94nc8jqebDqrv2KTYyxuGBvTpEugfx8A",
} as const;
