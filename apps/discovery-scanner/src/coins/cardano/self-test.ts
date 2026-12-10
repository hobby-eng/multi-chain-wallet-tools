// The Scanner's own Cardano keys checked at startup against the Deriver's rows of the same public
// phrase, "abandon … about" (BIP39's first test vector, whose entropy is 16 zero bytes): under the
// Icarus and Ledger roots, the stake address of account 0 and the payment key of its first receive
// address. Both derivations run here, so the Scanner reads the stake keys the Deriver shows.
import { hexToBytes, wipe } from "@ckd/core/crypto.js";
import { cardanoIcarusRoot } from "@ckd/core/cardano-icarus.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import type { CryptoSelfTestReport } from "@ckd/self-test-types";
import { cardanoPaymentCredential } from "@ckd/coins/cardano/address.js";
import { CardanoSeedKeys } from "@ckd/coins/cardano/addresses.js";
import { cardanoDerivation } from "@ckd/coins/cardano/index.js";
import { CARDANO_ROLES } from "@ckd/coins/cardano/profiles.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
/** The BIP39 seed of the phrase with no passphrase, as BIP39 computes it (PBKDF2, salt "mnemonic"). */
const LEDGER_SEED = hexToBytes(
  "5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc19a5ac40b389cd370d086206dec8aa6c43daea6690f20ad3d8d48b2d2ce9e38e4",
);

const CHECK = "Cardano Scanner stake and payment keys match the Deriver's · Icarus, Ledger";

/** The value of the field `id` of the first row the Deriver's variant `variant` shows for `role`. */
function deriverValue(variant: string, seed: Uint8Array, role: number, id: string): string {
  const derivation = cardanoDerivation(variant);
  if (derivation === undefined) throw new Error(`Discovery self-test failed: no ${variant}.`);
  const result = derivation({
    seed: seed.slice(),
    network: "mainnet",
    account: 0,
    branch: role,
    start: 0,
    count: 1,
  });
  try {
    const value = result.rows[0]?.basic.find((field) => field.key === id)?.value;
    if (value === undefined) throw new Error(`Discovery self-test failed: ${variant} ${id}.`);
    return value;
  } finally {
    clearDerivationResult(result);
  }
}

/** Compares the Scanner's keys below `material` with the Deriver's rows of `variant`. */
function compare(variant: string, master: "icarus" | "ledger", material: Uint8Array): void {
  const keys = CardanoSeedKeys.open(master, material);
  try {
    const stake = deriverValue(variant, material, CARDANO_ROLES.staking, "address");
    const receive = deriverValue(variant, material, CARDANO_ROLES.external, "address");
    if (keys.rewardAddress(0, 0) !== stake)
      throw new Error(`Discovery self-test failed: ${master} stake address.`);
    if (
      cardanoPaymentCredential(receive)?.hash !== keys.paymentKeyHash(0, CARDANO_ROLES.external, 0)
    )
      throw new Error(`Discovery self-test failed: ${master} payment key.`);
  } finally {
    keys.wipe();
  }
}

export function runCardanoScanSelfTest(): CryptoSelfTestReport {
  const started = performance.now();
  const icarus = cardanoIcarusRoot(PHRASE, "", "icarus");
  const seed = LEDGER_SEED.slice();
  try {
    compare("cardano", "icarus", icarus);
    compare("cardano-ledger", "ledger", seed);
  } finally {
    wipe(icarus, seed);
  }
  return { passed: true, checks: [CHECK], durationMs: Math.round(performance.now() - started) };
}
