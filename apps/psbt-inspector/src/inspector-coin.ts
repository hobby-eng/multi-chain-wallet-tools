// The facts of one coin the Inspector reads: its names and units, the encodings of its networks,
// what its PSBTs, transactions and scripts may hold, and how its messages are signed. Each coin's
// module (coins/<id>.ts) is the one source of its facts, and the build composes the modules of the
// coins it selects (inspector-coins.ts); every front end asks these facts instead of naming a coin.
import type { CompactHeaders } from "@ckd/core/compact-message-headers.js";
import type { Bip32Versions } from "@ckd/core/networks.js";
import type { ResultField } from "@ckd/core/types.js";

/** Every coin id the Inspector knows; a build holds the facts of its selected coins only. */
export type PsbtChain = "bitcoin" | "dash" | "litecoin" | "bitcoin-cash" | "dogecoin";
export type PsbtNetwork = "mainnet" | "testnet" | "regtest";
export type PsbtMapScope = "global" | "input" | "output";

/** The encodings of one network of a coin. */
export interface CoinNetwork {
  readonly p2pkh: number;
  readonly p2sh: number;
  /** An older P2SH version that the coin's wallets still read, such as Litecoin's 3… form. */
  readonly oldP2sh?: number;
  readonly wif: number;
  readonly versions: Bip32Versions;
  /** The Bech32 prefix of witness addresses; absent on a coin without SegWit. */
  readonly witnessHrp?: string;
  /** The CashAddr prefix of Bitcoin Cash's addresses. */
  readonly cashAddrPrefix?: string;
}

/** The output scripts a coin's consensus spends: legacy only, SegWit v0, or SegWit and Taproot. */
export type WitnessSupport = "none" | "segwit-v0" | "taproot";

/**
 * The PSBT fields a coin's format defines, per map: every field Bitcoin registers, all but some,
 * or only some. A field outside the set is kept and shown as unknown, never interpreted.
 */
export type PsbtFieldSet =
  | { readonly kind: "all" }
  | {
      readonly kind: "except" | "only";
      readonly types: Readonly<Record<PsbtMapScope, readonly number[]>>;
    };

/** What a coin's PSBT format holds. */
export interface CoinPsbt {
  /** The PSBT versions the format defines; version 0 is always among them. */
  readonly versions: readonly number[];
  readonly fields: PsbtFieldSet;
  /**
   * How an input's UTXO is written: Bitcoin's previous transaction (0x00) with its witness
   * output (0x01), or Bitcoin Cash Node's one output under 0x00.
   */
  readonly utxo: "previous-transaction" | "output";
  /** Whether a partial signature may be a 64-byte Schnorr signature, as Bitcoin Cash allows. */
  readonly schnorrPartialSignatures: boolean;
  /** Whether BIP-373 MuSig2 fields are validated. */
  readonly musig: boolean;
}

/** A coin's compact message signatures (Bitcoin Core's signmessage and its descendants). */
export interface CoinMessage {
  readonly magic: string;
  /** The signature headers its wallets write (compact-message-headers.ts). */
  readonly headers: CompactHeaders;
  /** Who writes the format, as the result names it: "Dash Core compact P2PKH". */
  readonly signer: string;
  readonly domain: string;
  /** The names of the SegWit script types that BIP137 headers prove, for a coin that reads them. */
  readonly segwitTypes?: Readonly<Record<"p2sh-p2wpkh" | "p2wpkh", string>>;
}

/** The parts of a Bitcoin Cash output that carries CashTokens (cash-tokens.ts). */
export interface TokenOutput {
  readonly summary: string;
  /** The output's locking bytecode after the token prefix. */
  readonly lockingBytecode: Uint8Array;
  /** The prefix could not be read: its bytes stay the locking bytecode, which is no Script. */
  readonly malformed?: true;
}

/** What a signature hash commits, as the signing analysis shows it (signing-commitments.ts). */
export interface SighashCommitments {
  readonly label: string;
  readonly known: boolean;
  readonly unusual: boolean;
  readonly currentInput: string;
  readonly otherInputs: string;
  readonly otherInputSequences: string;
  readonly outputs: string;
  readonly currentInputAmount: string;
}

/**
 * A coin's own signature hash, which every input of the coin uses, such as Bitcoin Cash's
 * SIGHASH_FORKID; a coin without one signs with Bitcoin's legacy, SegWit or Taproot hashes.
 */
export interface SighashRule {
  /** The signature protocol, as the signing analysis names it. */
  readonly protocol: string;
  /**
   * The commitments of the sighash `value`, null where no type is known; `bip143` gives those of a
   * base type under BIP143's digest in the input's own state (a finalized input's types are not
   * read), so that a rule built on that digest adds only its own flags and answers.
   */
  analyze(
    value: number | null,
    bip143: (base: number | null) => SighashCommitments,
  ): SighashCommitments;
}

/** Bitcoin Cash's CashAddr codec, which its coin module brings, so that no other build holds it. */
export interface CashAddrCodec {
  /** The CashAddr of a 160-bit hash, or of a 256-bit one (a longer script hash). */
  encode(prefix: string, type: "p2pkh" | "p2sh", hash: Uint8Array): string;
  /** The type and hash, of 160 or 256 bits, of a CashAddr under `prefix`; null for other text. */
  decode(text: string, prefix: string): { type: "p2pkh" | "p2sh"; hash: Uint8Array } | null;
}

/**
 * How a coin's node imports a multisig policy: a descriptor wallet through its command-line client,
 * a legacy watch-only wallet that takes the descriptors through importmulti, Dash Core's own
 * commands (dash-import.ts), or none, for a node without either.
 */
export type MultisigImport =
  { readonly kind: "descriptors" | "legacy-watch-only"; readonly cli: string } | "dash-core" | null;

/** An opcode's name in Script ASM and what it does, in one short line (script-opcodes.ts). */
export interface OpcodeFact {
  readonly name: string;
  readonly meaning: string;
  /** The script fails wherever the opcode stands, executed or not: disabled or always invalid. */
  readonly failsAnywhere?: true;
  /**
   * The script fails when the opcode runs outside a Tapscript leaf: reserved, undefined there, or
   * OP_RETURN.
   */
  readonly failsWhenRun?: true;
}

/** A coin's own script-hash output beside P2SH (InspectorCoin.ownScriptHash). */
export interface OwnScriptHash {
  /** The output's name, as results and the script decoder show it. */
  readonly name: string;
  /** The length of its hash in bytes. */
  readonly hashBytes: number;
  /** The hash a scriptPubKey of this form commits to; null for any other script. */
  hashOf(scriptPubKey: Uint8Array): Uint8Array | null;
  /** The scriptPubKey that commits to `hash`. */
  scriptPubKey(hash: Uint8Array): Uint8Array;
  /** The hash of `redeemScript` this output commits to. */
  redeemHash(redeemScript: Uint8Array): Uint8Array;
}

/** The output forms the policy builder and the multisig wallet offer for a coin. */
export type PolicyWrapper = "p2wsh" | "p2sh" | "p2tr" | "p2tr-musig2";

export interface InspectorCoin {
  readonly id: PsbtChain;
  /** The coin's name in menus and messages. */
  readonly name: string;
  /** The coin's reference node, such as "Dash Core". */
  readonly node: string;
  /** The implementation whose PSBT format the decoder follows. */
  readonly psbtFormat: string;
  readonly ticker: string;
  /** The name of one hundred-millionth of a coin, such as "sat" or "duffs". */
  readonly atomicUnit: string;
  /** The node's MAX_MONEY, in atomic units. */
  readonly maxMoney: bigint;
  /** The networks offered, mainnet first. */
  readonly networks: { readonly [network in PsbtNetwork]?: CoinNetwork };
  /** How the network menu names testnet for this coin. */
  readonly testnetLabel: string;
  readonly witness: WitnessSupport;
  /** Whether consensus enforces BIP68/BIP112 relative locks (CHECKSEQUENCEVERIFY). */
  readonly relativeLocks: boolean;
  /** Dash's DIP2 special transactions: a type and an extra payload after the lock time. */
  readonly specialTransactions: boolean;
  /**
   * Whether the node keeps the transaction version as a signed integer and shows it so: int32_t, or
   * Dash's int16_t beside its type. Bitcoin Core keeps an unsigned one. Consensus rules such as
   * BIP68 compare the unsigned value on every coin.
   */
  readonly signedVersion: boolean;
  /** The coin's own signature hash; absent on a coin that signs with Bitcoin's. */
  readonly sighashRule?: SighashRule;
  /** Whether the coin's node replaces a transaction that signals BIP125 replacement. */
  readonly replaceByFee: boolean;
  readonly psbt: CoinPsbt;
  /** Compact message signatures; null for Bitcoin, whose BIP-322 verifier is its own. */
  readonly message: CoinMessage | null;
  readonly policyWrappers: readonly PolicyWrapper[];
  readonly multisigImport: MultisigImport;
  /**
   * The output descriptors decoded for the coin: every form Bitcoin's decoder reads, SegWit v0 and
   * legacy forms, legacy forms only, or none, for a coin whose node has no descriptors.
   */
  readonly descriptorScope: "full" | "segwit-v0" | "legacy" | null;
  /**
   * Whether the BIP38 decryptor serves the coin. Every coin of the Inspector has a P2PKH address for
   * BIP38's address hash today; the flag stays per coin for a coin added without one.
   */
  readonly bip38: boolean;
  /** The BIP21-style payment URI scheme of an address QR code; none where the address has one. */
  readonly paymentUriScheme: ResultField["paymentUriScheme"];
  /** Splits a CashTokens prefix from an output script; absent on a coin without tokens. */
  readonly tokenOutput?: (script: Uint8Array) => TokenOutput | null;
  /** The CashAddr codec of a coin whose networks have a CashAddr prefix. */
  readonly cashAddr?: CashAddrCodec;
  /**
   * The name of an output template of the coin's own, which has no address, such as Dash's shared
   * masternode collateral or a witness program to which the coin gives its own meaning; null for
   * any other script.
   */
  readonly ownOutputType?: (script: Uint8Array) => string | null;
  /** The name of the coin's special transaction type `type`; null for a number it does not define. */
  readonly specialTransactionName?: (type: number) => string | null;
  /**
   * The opcodes whose name or meaning the coin's node defines otherwise than Bitcoin Core does, by
   * byte; absent on a coin that reads Bitcoin's (script-opcodes.ts).
   */
  readonly scriptOpcodes?: Readonly<Record<number, OpcodeFact>>;
  /**
   * A script-hash output of the coin's own beside P2SH, whose address is the coin's CashAddr P2SH of
   * its longer hash; absent on a coin without one.
   */
  readonly ownScriptHash?: OwnScriptHash;
  /**
   * The most opcodes above OP_16 one script may hold, run or not; absent: Bitcoin's 201; null where
   * the coin counts none.
   */
  readonly maximumOpcodes?: number | null;
  /** The deepest a script may nest its branches and loops, run or not; absent: no limit. */
  readonly maximumControlDepth?: number;
  /** The longest push the coin's node writes as a number in asm; absent: 4, as Bitcoin Core. */
  readonly asmNumberBytes?: number;
  /**
   * The bare multisig forms the coin's node types as multisig (decodescript) beyond OP_m <key>…
   * OP_n OP_CHECKMULTISIG with direct pushes: `pushedCounts`, a count of 17 to 20 as a pushed number;
   * `anyKeyPush`, a key pushed with OP_PUSHDATA1, 2 or 4. Absent: neither.
   */
  readonly bareMultisigForms?: { readonly pushedCounts?: true; readonly anyKeyPush?: true };
  /**
   * The largest push the coin's consensus takes, in bytes, which bounds a P2SH redeem script
   * (consensus-limits.ts redeemScriptLimit); absent where it is Bitcoin's 520.
   */
  readonly maximumScriptElementBytes?: number;
  /** Whether the coin's node names witness v1 program 4e73 a pay-to-anchor (P2A) output. */
  readonly payToAnchor?: boolean;
  /** Why a transaction with Litecoin's MWEB flag (0x08) is refused; absent on other coins. */
  readonly mwebRefusal?: string;
}

/** Whether `set` defines field `type` of a `scope` map. */
export function definesField(set: PsbtFieldSet, scope: PsbtMapScope, type: bigint): boolean {
  if (set.kind === "all") return true;
  const listed = set.types[scope].includes(Number(type));
  return set.kind === "only" ? listed : !listed;
}
