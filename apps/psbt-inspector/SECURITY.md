# PSBT & Multisig Inspector security boundary

The standalone artifact has no network, storage, frames, external assets, dynamic JavaScript evaluation, or broadcast capability. The Multi-Chain artifact embeds the pinned `btcutil-js` WebAssembly module used for BIP-322 verification and permits only WebAssembly compilation in its script CSP; the Dash Community artifact excludes that module. It parses untrusted PSBT bytes with bounded collection sizes and rejects duplicate keys, non-minimal CompactSize integers, unsupported versions, trailing data, and chain/version combinations it does not support.

The policy and wallet builders accept public keys, not private keys. The descriptor decoder and ranged wallet builder accept public extended keys and never persist or transmit them; xpubs still reveal wallet structure and address history and should be handled as privacy-sensitive data. Generated scripts, descriptors, imports and addresses must be tested with valueless testnet funds and independently verified before use. Arbitrary scripts can create permanently unspendable outputs, and wallet/hardware support for multisig, descriptors, Miniscript and timelocks varies.

The BIP38 keys tab is an explicit local secret-handling boundary with two sub-tabs. Encrypt accepts up to 200 plaintext private keys (WIF or 64 hexadecimal digits) and a password typed twice, and decrypts each result again to compare it with the key before showing it. Decrypt accepts up to 200 encrypted private keys with one shared password, derives each standard BIP38 key sequentially with `scrypt`, and verifies every address hash for the selected network of Bitcoin, Bitcoin Cash, Dash, Dogecoin or Litecoin. Typed keys and recovered WIF/hex output are masked until the field's Show button or Show private keys is pressed. Clear invalidates the active batch and removes input and output DOM values; hiding or unfocusing the page masks them again. JavaScript strings cannot be reliably wiped, so close the offline page after sweeping recovered keys and clear any clipboard contents.

Dash multisig address tests include Dash Core dev-branch BIP67 `sh(sortedmulti(...))` P2SH vectors. The reviewed Dash descriptor scope remains the standard Dash Core L1 descriptor set (`pk`, `pkh`, `sh`, `multi`, `sortedmulti`, `addr`, `raw`, `combo`); no additional Dash P2PKH/P2SH address family was found in the checked dev-branch documentation.

Message verification consumes only a claimed address, exact message, and public signature. It never requests a private key. Bitcoin BIP-322 verification delegates consensus Script evaluation to the embedded btcd-derived engine; the compact-message verification of Bitcoin Cash, Dash, Dogecoin and Litecoin recovers a public key and compares its address. A successful message proof establishes control of the relevant spending condition for that exact message, not identity, authorization for another action, or transaction validity.

## September 2026 local audit corrections

Custom Tapscript compilation now validates literal x-only curve points before
using compiler safety labels. Inspector verification results are bound to an
input revision and discarded after edits or Clear. Descriptor expansion checks
context, arity, origins and multipath bounds before constructing output scripts.
PSBT known-field schemas, UTXO outpoint binding, nonce point shapes and partial
scalar ranges are validated; structural decoding is not a signature check or a
proof of blockchain inclusion. See `../../docs/audits/0.1.4.md#aud-005`
for the tested snapshot and remaining boundaries.
