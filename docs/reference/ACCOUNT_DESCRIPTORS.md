# Account descriptor exports

[Deriver](../../apps/key-derivation/docs/GUIDE.md) · [Scanner](../../apps/discovery-scanner/docs/GUIDE.md) · [Multisig](MULTISIG.md)

Open **Account export** to save the selected account and address type. The origin
`[fingerprint/path]` records how the wallet derived the account key. Don't apply that path again to
the exported key. An account export cannot restore the rest of the wallet.

| Profile               | Descriptor expression | Account origin on mainnet |
| --------------------- | --------------------- | ------------------------- |
| Bitcoin Legacy        | `pkh(KEY)`            | `m/44'/0'/account'`       |
| Bitcoin Nested SegWit | `sh(wpkh(KEY))`       | `m/49'/0'/account'`       |
| Bitcoin Native SegWit | `wpkh(KEY)`           | `m/84'/0'/account'`       |
| Bitcoin Taproot       | `tr(KEY)`             | `m/86'/0'/account'`       |
| Dash Core             | `pkh(KEY)`            | `m/44'/5'/account'`       |
| Dash legacy mobile    | `pkh(KEY)`            | `m/account'`              |
| Dash Mobile CoinJoin  | `pkh(KEY)`            | `m/9'/5'/4'/account'`     |

Testnet uses coin type `1'` where the path has a coin type and uses `tpub` or `tprv` keys. Legacy
mobile has no coin type. For Taproot, `tr()` applies the tweak to the untweaked key.

The raw file contains two checksummed descriptors. The receive branch ends in `/0/*` and the change
branch ends in `/1/*`. The wildcard covers future indexes, including those beyond
the rows on screen.

> [!WARNING]
> **Public descriptors** contain an `xpub` or `tpub`. They reveal account activity. **Private descriptors** contain an unencrypted `xprv` or `tprv` and allow spending. The checksum detects typing errors. It cannot protect a private key.

## Non-default accounts

Use the original wallet's account number and scheme. The export preserves a nonzero account number.
Another wallet may need that number to discover the same addresses.

## Core import

Choose the correct coin and network. Bitcoin and Dash can use the same extended-key prefixes. Use a
descriptor wallet with private keys disabled for public imports. For private imports, the wallet
must accept private keys. Dash Core documents `importdescriptors` from 21.0.0. Bitcoin Taproot
requires support for `tr()`.

1. Use a separate Core wallet if you want to preserve its existing address generation. An active
   import replaces the active descriptor for that type and branch.
2. Check the one-line `importdescriptors` command in the dialog or the downloaded
   `.core-import.txt` file. It marks receive as `internal: false` and change as `internal: true`.
   Both have `active: true`.
3. Check the rescan time. The default `timestamp: 0` requests a full historical scan. A later time
   must precede the first activity you want to find. Use `"now"` only for unused outputs.
4. Run the command in the selected wallet's Core console. Check the RPC result for both branches
   and compare addresses with the Deriver.

The export omits `range` and `next_index`. Core chooses its initial keypool range. A large gap of
unused addresses can require a larger range and another scan. Historical rescans require the
relevant blockchain data.

## Scanner handoff

1. In **Account export**, choose **Raw descriptors · Scanner / other wallets**, then
   **Copy public descriptors**.
2. In the [Scanner](../../apps/discovery-scanner/docs/GUIDE.md), choose **Public keys**, select the
   coin and paste one descriptor per line. For automatic Dash detection, prefix each line with
   `dash-descriptor:`.
3. Include both branches to check receive and change. The Scanner rejects private descriptors and
   does not accept `/<0;1>/*` in place of the two lines.

## Verification and references

Automated tests compare exported account descendants on both networks with independent ethers HD
derivation, check both branches and a later index, retain existing Bitcoin address vectors, and
verify the published Dash descriptor checksum example. These checks are not a claim that a live
Core RPC import was executed.

- [Bitcoin Core descriptor language](https://github.com/bitcoin/bitcoin/blob/master/doc/descriptors.md)
- [Dash descriptor utilities and xpub/xprv syntax](https://docs.dash.org/en/stable/docs/core/api/remote-procedure-calls-util.html#deriveaddresses)
- [Dash importdescriptors and listdescriptors](https://docs.dash.org/en/stable/docs/core/api/remote-procedure-calls-wallet.html#importdescriptors)
- [BIP380 checksum specification](https://github.com/bitcoin/bips/blob/master/bip-0380.mediawiki)
- [Upstream follow-up checklist](../ROADMAP.md#dash-address-and-descriptor-evolution)

### Descriptor files are not PSBT files

A PSBT contains a transaction for signing. A descriptor describes wallet scripts and keys. Renaming
a descriptor text file to `.psbt` does not convert it and causes an invalid PSBT magic bytes error.
Use the wallet’s `importdescriptors` RPC for descriptor imports, not its
PSBT transaction loading action.
