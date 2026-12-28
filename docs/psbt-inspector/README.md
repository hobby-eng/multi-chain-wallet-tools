# PSBT & Multisig Inspector

The Inspector reads partially signed transactions and reconstructs shared wallet addresses offline.
It shows what each output pays and what the script requires to spend it. Signing and broadcasting
stay in your wallet.

Use public test data to evaluate this review build. A failed startup self-test keeps the controls
locked. An offline inspection cannot establish whether an input is still unspent.

[Inspector guide](GUIDE.md) · [Field reference](HELP.md) · [Coins and formats](GUIDE.md#coins-and-formats) · [How it works](#how-it-works) · [Security](SECURITY.md)

1. **Review a PSBT.** Inspect inputs, output amounts and destination addresses. Check each
   proposed change address against your wallet. Missing input values can prevent a fee calculation.
2. **Read a script or descriptor.** Check which keys can sign, how many signatures are needed and
   whether a time or block-height condition applies.
3. **Reconstruct a shared wallet.** Compare the threshold, cosigner keys and their order with
   the original [multisig policy](../reference/MULTISIG.md). Confirm a known address
   before relying on the reconstructed wallet.
4. **Check public proofs.** Verify a supported message signature with the exact text and address.
   [Message formats](../reference/MESSAGE_SIGNING.md) vary by network and address type.
5. **Work with BIP38 keys.** Encrypt or decrypt supported individual private keys locally.
   Keep any plaintext keys and exported files offline.

[Bitcoin Core test vectors](../../apps/psbt-inspector/tests/upstream/bitcoin-core-rpc-psbt.json) · [Script and message checks](GUIDE.md#check-a-policy-or-public-proof)

## How it works

**Transaction file → inputs and outputs → payment review.** The Inspector runs offline.

The selected network determines how the Inspector displays addresses. It reads the transaction and
any previous outputs supplied in the file. When it knows all the input amounts, it can compare them
with the outputs to calculate the fee. It cannot ask the blockchain whether an
input has already been spent.

The policy builder also works without a transaction file. It uses the cosigners' public keys and
spending rules to reconstruct the script and its address.

<details>
<summary>Inspector source code</summary>

The [application](../../apps/psbt-inspector/src/app.ts) connects the controls to the
[PSBT parser](../../apps/psbt-inspector/src/psbt.ts) and the
[coin-specific implementations](../../apps/psbt-inspector/src/coins).

</details>
