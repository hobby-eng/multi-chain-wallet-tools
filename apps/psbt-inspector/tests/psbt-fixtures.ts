// Public vectors that the Inspector's descriptor, policy and PSBT tests share.
import DASH_CORE_BIP67_FIXTURE from "./upstream/dash-core-rpc-bip67.json";

/**
 * Official Dash Core v23.1.8 sortedmulti P2SH vectors (unchanged on master 3a0c938), SHA-256
 * 9087f6bee68d1cdbcf4d6940d665e1743b7b15c6b576211c40a343a1f433ecaf: each vector's public keys, its
 * redeemScript and its address.
 */
export const DASH_CORE_BIP67_VECTORS = DASH_CORE_BIP67_FIXTURE as unknown as readonly [
  {
    readonly keys: readonly [string, string, ...string[]];
    readonly script: string;
    readonly address: string;
  },
  ...Array<{
    readonly keys: readonly [string, string, ...string[]];
    readonly script: string;
    readonly address: string;
  }>,
];

/** The two account xpubs of BIP-390's synthetic aggregate-xpub vectors. */
export const BIP390_XPUBS = [
  "xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL",
  "xpub68NZiKmJWnxxS6aaHmn81bvJeTESw724CRDs6HbuccFQN9Ku14VQrADWgqbhhTHBaohPX4CjNLf9fq9MYo6oDaPPLPxSb7gwQN3ih19Zm4Y",
] as const;
