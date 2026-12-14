// Bitcoin Cash's signature hash (Bitcoin Cash Node v29.2.0, src/script/sighashtype.h): BIP143's
// digest for every input, legacy ones included, which commits the input's amount and which
// SIGHASH_FORKID (0x40) must select; SIGHASH_UTXOS (0x20, May 2023) also commits every spent
// output and excludes ANYONECANPAY.
import type { SighashCommitments, SighashRule } from "../inspector-coin.js";

const SIGHASH_FORKID = 0x40;
const SIGHASH_UTXOS = 0x20;
const SIGHASH_ANYONECANPAY = 0x80;
const MAX_SIGHASH_BYTE = 0xff;

/** Every commitment of a signature hash that Bitcoin Cash refuses. */
function refused(label: string): SighashCommitments {
  const text = "Invalid · Bitcoin Cash nodes refuse this signature hash";
  return {
    label,
    known: false,
    unusual: true,
    currentInput: text,
    otherInputs: text,
    otherInputSequences: text,
    outputs: text,
    currentInputAmount: text,
  };
}

export const BITCOIN_CASH_SIGHASH: SighashRule = {
  protocol: "Bitcoin Cash · SIGHASH_FORKID / BIP143 digest",
  analyze(value, bip143) {
    if (value === null || value > MAX_SIGHASH_BYTE) return bip143(value);
    const hex = `0x${value.toString(16).padStart(2, "0")}`;
    if ((value & SIGHASH_FORKID) === 0) return refused(`Sighash ${hex} without SIGHASH_FORKID`);
    const utxos = (value & SIGHASH_UTXOS) !== 0;
    if (utxos && (value & SIGHASH_ANYONECANPAY) !== 0)
      return refused(`Sighash ${hex}: SIGHASH_UTXOS with ANYONECANPAY`);
    const base = bip143(value & ~(SIGHASH_FORKID | SIGHASH_UTXOS));
    if (!base.known) return { ...base, label: `Unknown sighash value ${hex}` };
    return {
      ...base,
      label: `${base.label}${utxos ? " | UTXOS" : ""} | FORKID`,
      otherInputs: utxos
        ? `${base.otherInputs} · with every spent output's amount and script (SIGHASH_UTXOS)`
        : base.otherInputs,
    };
  },
};
