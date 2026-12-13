// Bounded synthetic framing literals following DIP2's version/type header and
// DIP4 CbTx v1 (uint16 version, uint32 height, 32-byte MN-list Merkle root).
// These assert serialization, not consensus validity or blockchain inclusion.
const ZERO_HASH = "0000000000000000000000000000000000000000000000000000000000000000";
export const DASH_SPECIAL_PAYLOAD = "010001000000" + ZERO_HASH;
export const DASH_SPECIAL_TRANSACTION_BODY =
  "0300050001" + ZERO_HASH + "ffffffff025151ffffffff010100000000000000015100000000";
// The wire vector has a 38-byte payload and a canonical single-byte length.
export const DASH_SPECIAL_WIRE = DASH_SPECIAL_TRANSACTION_BODY + "26" + DASH_SPECIAL_PAYLOAD;
// One input, one OP_TRUE output worth zero: 61 bytes, unsigned and without a payload.
export const DASH_UNSIGNED_TRANSACTION =
  "0200000001" + ZERO_HASH + "0000000000ffffffff010000000000000000015100000000";
export const DASH_MINIMAL_PSBT = "70736274ff01003d" + DASH_UNSIGNED_TRANSACTION + "000000";
// A DIP2 version 3 type 8 asset-lock transaction, built by hand to the layout of Dash Core
// v24.0.6 (src/primitives/transaction.h, CMutableTransaction's SERIALIZE_METHODS) and checked
// against it byte by byte. dashd did not produce it, but Dash Core v23.1.8's decodepsbt and
// decoderawtransaction read it with the same txid and assetLockTx payload. The payload follows
// the lock time, CompactSize-prefixed: one input, an OP_RETURN output locking 100,000 duffs, and
// a payload of version 1 with one 100,000-duff P2PKH credit output (36 bytes).
export const DASH_ASSET_LOCK_PAYLOAD =
  "0101a086010000000000" + "1976a914" + "22".repeat(20) + "88ac";
export const DASH_ASSET_LOCK_TRANSACTION =
  "0300080001" +
  "11".repeat(32) +
  "0000000000ffffffff01a086010000000000026a000000000024" +
  DASH_ASSET_LOCK_PAYLOAD;
// The PSBT carries that transaction as its global unsigned transaction (99 bytes).
export const DASH_ASSET_LOCK_PSBT = "70736274ff010063" + DASH_ASSET_LOCK_TRANSACTION + "000000";
// Its transaction ID, SHA-256d of those bytes, reversed: Dash Core's txid covers the payload too.
// Computed independently with Python's hashlib.
export const DASH_ASSET_LOCK_TXID =
  "c4770dfae6367ede0814de5c4d8560e3657acffe4339917b2dc0906d35e31500";
