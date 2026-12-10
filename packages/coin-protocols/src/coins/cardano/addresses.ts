// Cardano's keys of one seed as the Discovery Scanner reads them: below one CIP-3 root, the reward
// address of an account's stake key (m/1852'/1815'/account'/2/index) and the hashes of its payment
// keys (roles 0 and 1), public values only. The root, and every account and role key held to
// derive more, are wiped together by wipe().
import { assertIndex } from "@ckd/core/bip32-limits.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import { Bip32Ed25519Key, type Bip32Ed25519Level } from "../../bip32-ed25519.js";
import { cardanoKeyHash, cardanoRewardAddress } from "./address.js";
import {
  CARDANO_COIN_TYPE,
  CARDANO_PURPOSE,
  CARDANO_ROLES,
  CardanoProfile,
  type CardanoMaster,
} from "./profiles.js";

const hardened = (index: number): Bip32Ed25519Level => ({ index, hardened: true });
const normal = (index: number): Bip32Ed25519Level => ({ index, hardened: false });

/** The payment roles of CIP-1852: receive (0) and change (1) addresses. */
export const CARDANO_PAYMENT_ROLES: readonly number[] = Object.freeze([
  CARDANO_ROLES.external,
  CARDANO_ROLES.internal,
]);

/** The public keys of one seed's Cardano accounts below one CIP-3 root. */
export class CardanoSeedKeys implements Disposable {
  readonly #root: Bip32Ed25519Key;
  /** The role keys m/1852'/1815'/account'/role derived so far, by "account/role". */
  readonly #branches = new Map<string, Bip32Ed25519Key>();
  #wiped = false;

  private constructor(root: Bip32Ed25519Key) {
    this.#root = root;
  }

  /**
   * The keys below the root of `master`: for Icarus and Icarus-Trezor, `material` is the CIP-3
   * root (@ckd/core/cardano-icarus.js); for Ledger, the BIP39 seed. The caller wipes `material`.
   */
  static open(master: CardanoMaster, material: Uint8Array): CardanoSeedKeys {
    return new CardanoSeedKeys(
      master === "ledger"
        ? Bip32Ed25519Key.fromLedgerSeed(material)
        : Bip32Ed25519Key.fromRoot(material),
    );
  }

  /** The reward address (stake1u…) of the stake key m/1852'/1815'/account'/2/index. */
  rewardAddress(account: number, index: number): string {
    return cardanoRewardAddress(this.#publicKey(account, CARDANO_ROLES.staking, index));
  }

  /** The hash (hex) of the payment key m/1852'/1815'/account'/role/index, role 0 or 1. */
  paymentKeyHash(account: number, role: number, index: number): string {
    if (!CARDANO_PAYMENT_ROLES.includes(role)) throw new Error("A payment key's role is 0 or 1.");
    return bytesToHex(cardanoKeyHash(this.#publicKey(account, role, index)));
  }

  /** The path of one key, m/1852'/1815'/account'/role/index. */
  static path(account: number, role: number, index: number): string {
    assertIndex(account, "Account");
    assertIndex(index, "Address index");
    return `m/${CARDANO_PURPOSE}'/${CARDANO_COIN_TYPE}'/${account}'/${CardanoProfile.role(role)}/${index}`;
  }

  /** Erases the root and every key held below it. */
  wipe(): void {
    this.#wiped = true;
    this.#root.wipe();
    for (const key of this.#branches.values()) key.wipe();
    this.#branches.clear();
  }

  [Symbol.dispose](): void {
    this.wipe();
  }

  /** The public key of m/1852'/1815'/account'/role/index; the index's private key is wiped. */
  #publicKey(account: number, role: number, index: number): Uint8Array {
    assertIndex(index, "Address index");
    const key = this.#branch(account, role).derive([normal(index)]);
    try {
      return key.publicKey();
    } finally {
      key.wipe();
    }
  }

  /** The role key m/1852'/1815'/account'/role, derived once and held until wipe(). */
  #branch(account: number, role: number): Bip32Ed25519Key {
    if (this.#wiped) throw new Error("These Cardano keys were wiped.");
    assertIndex(account, "Account");
    const id = `${account}/${CardanoProfile.role(role)}`;
    let branch = this.#branches.get(id);
    if (branch === undefined) {
      branch = this.#root.derive([
        hardened(CARDANO_PURPOSE),
        hardened(CARDANO_COIN_TYPE),
        hardened(account),
        normal(role),
      ]);
      this.#branches.set(id, branch);
    }
    return branch;
  }
}
