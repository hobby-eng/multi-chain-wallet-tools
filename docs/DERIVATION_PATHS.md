# Derivation paths

[Deriver guide](../apps/key-derivation/docs/GUIDE.md) · [Supported coins](../README.md#supported-coins-and-networks) · [Account descriptors](reference/ACCOUNT_DESCRIPTORS.md)

These are mainnet receive paths. Select a coin name for wallet variants and address formats. Dash
Community includes only Dash.

## Read a path

For Bitcoin Native SegWit, `m/84'/0'/0'/0/7` means account 0, receive branch 0, address index 7
(the eighth address). An apostrophe marks a hardened step. An account public key cannot derive a
different hardened account.

For Avalanche X-Chain and P-Chain, Advanced mode also shows the Fuji testnet address
for the same key.

Use the order shown in each row. Some wallets put the address index earlier in the path, or use a
role instead of a change branch.

## Paths by coin

<table>
  <thead>
    <tr><th>Coin</th><th>Wallet or key type</th><th>Receive path</th><th>Result</th></tr>
  </thead>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="4"><a href="HELP.md#bitcoin">Bitcoin</a></th>
      <td>Taproot · BIP86 (default)</td>
      <td><code>m/86'/0'/account'/0/index</code></td>
      <td>P2TR, <code>bc1p…</code></td>
    </tr>
    <tr>
      <td>Native SegWit · BIP84</td>
      <td><code>m/84'/0'/account'/0/index</code></td>
      <td>P2WPKH, <code>bc1q…</code></td>
    </tr>
    <tr>
      <td>Nested SegWit · BIP49</td>
      <td><code>m/49'/0'/account'/0/index</code></td>
      <td>P2SH-P2WPKH, <code>3…</code></td>
    </tr>
    <tr>
      <td>Legacy · BIP44</td>
      <td><code>m/44'/0'/account'/0/index</code></td>
      <td>P2PKH, <code>1…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="2"><a href="HELP.md#avalanche">Avalanche</a></th>
      <td>C-Chain (default)</td>
      <td><code>m/44'/60'/account'/branch/index</code></td>
      <td>The Ethereum address, <code>0x…</code></td>
    </tr>
    <tr>
      <td>X-Chain, P-Chain</td>
      <td><code>m/44'/9000'/account'/0/index</code></td>
      <td><code>X-avax1…</code>, <code>P-avax1…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="2"><a href="HELP.md#bitcoin-cash">Bitcoin Cash</a></th>
      <td>Coin type 145 (default)</td>
      <td><code>m/44'/145'/account'/0/index</code></td>
      <td>P2PKH, <code>bitcoincash:q…</code></td>
    </tr>
    <tr>
      <td>Coin type 0</td>
      <td><code>m/44'/0'/account'/0/index</code></td>
      <td>P2PKH, <code>bitcoincash:q…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#bnb-smart-chain">BNB Smart Chain</a></th>
      <td>BIP44</td>
      <td><code>m/44'/60'/account'/branch/index</code></td>
      <td>The Ethereum address, <code>0x…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#cardano">Cardano</a></th>
      <td>Icarus (default), Ledger, Icarus-Trezor</td>
      <td><code>m/1852'/1815'/account'/role/index</code></td>
      <td><code>addr1…</code>, <code>stake1…</code>. Each type has its own master key.</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#cosmos">Cosmos</a></th>
      <td>BIP44</td>
      <td><code>m/44'/118'/account'/branch/index</code></td>
      <td><code>cosmos1…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="11"><a href="HELP.md#dash">Dash</a></th>
      <td><strong>Core payments</strong><br>BIP44 (default)</td>
      <td><code>m/44'/5'/account'/0/index</code></td>
      <td>P2PKH, <code>X…</code></td>
    </tr>
    <tr>
      <td>Legacy mobile</td>
      <td><code>m/account'/0/index</code></td>
      <td>P2PKH, <code>X…</code></td>
    </tr>
    <tr>
      <td>Mobile CoinJoin · DIP9</td>
      <td><code>m/9'/5'/4'/account'/0/index</code></td>
      <td>P2PKH, <code>X…</code></td>
    </tr>
    <tr>
      <td><strong>Multisig</strong><br>Purpose48 cosigner</td>
      <td><code>m/48'/5'/account'/0'/0/index</code></td>
      <td>Cosigner key of a P2SH wallet</td>
    </tr>
    <tr>
      <td>Core pkh signer</td>
      <td><code>m/44'/5'/account'/0/index</code></td>
      <td>Cosigner key of a P2SH wallet</td>
    </tr>
    <tr>
      <td><strong>Platform</strong><br>Payments · DIP17, DIP18</td>
      <td><code>m/9'/5'/17'/account'/0'/index</code></td>
      <td><code>dash1…</code></td>
    </tr>
    <tr>
      <td><strong>Identities</strong><br>Registration · DIP13</td>
      <td><code>m/9'/5'/5'/0'/0'/identity_index'/key_id'</code></td>
      <td>Four registration keys per identity</td>
    </tr>
    <tr>
      <td>Funding · DIP13</td>
      <td><code>m/9'/5'/5'/feature'/index</code></td>
      <td>P2PKH of an asset lock, <code>X…</code></td>
    </tr>
    <tr>
      <td><strong>DashPay</strong><br>Contacts · DIP15</td>
      <td><code>m/9'/5'/15'/account'/own_id/contact_id/index</code></td>
      <td>P2PKH on which the contact pays, <code>X…</code></td>
    </tr>
    <tr>
      <td><strong>Masternodes</strong><br>DIP9</td>
      <td><code>m/9'/5'/3'/feature'/index</code></td>
      <td>Owner, voting, operator (BLS) and Platform node (Ed25519) keys</td>
    </tr>
    <tr>
      <td><strong>Shielded</strong><br>Orchard · ZIP-32</td>
      <td><code>m/32'/5'/account'</code></td>
      <td><code>dash1…</code>, one per diversifier index</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#dogecoin">Dogecoin</a></th>
      <td>BIP44</td>
      <td><code>m/44'/3'/account'/0/index</code></td>
      <td>P2PKH, <code>D…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#ethereum">Ethereum</a></th>
      <td>EOA · BIP44</td>
      <td><code>m/44'/60'/account'/branch/index</code></td>
      <td>EIP-55, <code>0x…</code>, the same on every EVM network</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#ethereum-classic">Ethereum Classic</a></th>
      <td>BIP44</td>
      <td><code>m/44'/61'/account'/branch/index</code></td>
      <td>EIP-55, <code>0x…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="2"><a href="HELP.md#hedera">Hedera</a></th>
      <td>Ed25519 (default)</td>
      <td><code>m/44'/3030'/0'/0'/index'</code></td>
      <td>Account alias <code>0.0.(key)</code></td>
    </tr>
    <tr>
      <td>ECDSA · BIP44</td>
      <td><code>m/44'/3030'/account'/branch/index</code></td>
      <td>Account alias and EVM address <code>0x…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#injective">Injective</a></th>
      <td>BIP44</td>
      <td><code>m/44'/60'/account'/branch/index</code></td>
      <td><code>inj1…</code> and its <code>0x…</code> form</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="3"><a href="HELP.md#litecoin">Litecoin</a></th>
      <td>Native SegWit · BIP84 (default)</td>
      <td><code>m/84'/2'/account'/0/index</code></td>
      <td>P2WPKH, <code>ltc1q…</code></td>
    </tr>
    <tr>
      <td>Nested SegWit · BIP49</td>
      <td><code>m/49'/2'/account'/0/index</code></td>
      <td>P2SH-P2WPKH, <code>M…</code></td>
    </tr>
    <tr>
      <td>Legacy · BIP44</td>
      <td><code>m/44'/2'/account'/0/index</code></td>
      <td>P2PKH, <code>L…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="2"><a href="HELP.md#near">NEAR</a></th>
      <td><code>m/44'/397'/i'</code> (default)</td>
      <td><code>m/44'/397'/index'</code></td>
      <td>Implicit account, 64 hex digits</td>
    </tr>
    <tr>
      <td>Ledger</td>
      <td><code>m/44'/397'/0'/0'/index'</code></td>
      <td>Implicit account, 64 hex digits</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#polygon">Polygon</a></th>
      <td>BIP44</td>
      <td><code>m/44'/60'/account'/branch/index</code></td>
      <td>The Ethereum address, <code>0x…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="2"><a href="HELP.md#solana">Solana</a></th>
      <td>Phantom, Solflare (default)</td>
      <td><code>m/44'/501'/index'/0'</code></td>
      <td>Base58 public key</td>
    </tr>
    <tr>
      <td>Ledger</td>
      <td><code>m/44'/501'/index'</code></td>
      <td>Base58 public key</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#stellar">Stellar</a></th>
      <td>SEP-0005</td>
      <td><code>m/44'/148'/index'</code></td>
      <td><code>G…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="3"><a href="HELP.md#ton">TON</a></th>
      <td>Trust Wallet (default)</td>
      <td><code>m/44'/607'/index'</code></td>
      <td>W5, v4R2 and v3R2 wallets, <code>UQ…</code></td>
    </tr>
    <tr>
      <td>Ledger</td>
      <td><code>m/44'/607'/0'/0'/index'/0'</code></td>
      <td>W5, v4R2 and v3R2 wallets, <code>UQ…</code></td>
    </tr>
    <tr>
      <td>Telegram wallet</td>
      <td>–</td>
      <td>One key of a TON phrase, without a path</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#tron">Tron</a></th>
      <td>BIP44</td>
      <td><code>m/44'/195'/account'/branch/index</code></td>
      <td><code>T…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#tokens-and-coins">USDC, USDT (Tether)</a></th>
      <td>The types of the chosen network's coin</td>
      <td>–</td>
      <td>The address of that coin, which holds the token</td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="1"><a href="HELP.md#xrp">XRP</a></th>
      <td>BIP44</td>
      <td><code>m/44'/144'/account'/branch/index</code></td>
      <td><code>r…</code></td>
    </tr>
  </tbody>
  <tbody>
    <tr>
      <th scope="rowgroup" rowspan="2"><a href="HELP.md#zcash">Zcash</a></th>
      <td>Transparent · BIP44 (default)</td>
      <td><code>m/44'/133'/account'/0/index</code></td>
      <td>P2PKH, <code>t1…</code></td>
    </tr>
    <tr>
      <td>Shielded Orchard and Sapling · ZIP-32</td>
      <td><code>m/32'/133'/account'</code></td>
      <td><code>u1…</code>, <code>zs1…</code>, one per diversifier index</td>
    </tr>
  </tbody>
</table>

## Account, branch and network

- `account`, `index` and the Dash `identity_index` start at 0. In some wallets a hardened `index'`
  counts accounts or keys.
- `branch` is the address branch, usually 0. Cardano uses `role` 0 for receive, 1 for change and 2
  for the stake key.
- Where supported, change uses `/1` in place of `/0`. This applies to Bitcoin, Bitcoin Cash,
  Dogecoin, Litecoin, transparent Zcash, Avalanche X-Chain and P-Chain, and Dash Core, legacy
  mobile and multisig.
- Dash Platform uses the separate hardened key class `1'` for internal results. Dash CoinJoin shows
  both branches together.
- The Bitcoin and Dash network selector offers testnet. A path with a coin type uses `1'` there.
  The Avalanche Fuji display is an alternate encoding for the same key.

<details>
<summary>Key classes, identity IDs and binary encodings for the Dash rows</summary>

**Core.** The mainnet P2PKH, P2SH and WIF version bytes are 76, 16 and 204. Testnet uses
140, 19 and 239. Extended keys use the Bitcoin mainnet and testnet prefixes.

**Platform payments.** DIP17 hardens the path through key class (`0'` for receive and `1'` for
internal payments). The normal leaf index ends at 2,147,483,647. The result is a 32-byte scalar.
The WIF shown in Advanced is a Dash-compatible transport format.

DIP18 displays `0xb0 || HASH160(compressed_public_key)` as Bech32m with prefix `dash` or `tdash`.
The SDK indexes balances by the storage encoding, `0x00 || HASH160(compressed_public_key)`.

**Identity keys.** The four hardened default IDs select authentication keys at master, critical
and high security levels, followed by a critical transfer key. Purpose and security level are
metadata. The key ID alone cannot establish them.

```text
m/9'/coin_type'/5'/1'/index   identity registration
m/9'/coin_type'/5'/2'/index   identity top-up (any identity)
m/9'/coin_type'/5'/2'/identity_index'/index   identity top-up bound to one identity
m/9'/coin_type'/5'/3'/index   invitation, as the deployed wallets derive it
m/9'/coin_type'/5'/3'/index'  invitation, as the DIP13 text and Dash Core v24 derive it
m/9'/coin_type'/5'/4'/index   Platform address top-up
m/9'/coin_type'/5'/5'/index   shielded pool top-up
```

A funding key can recover an unconsumed asset lock. Once Platform consumes the lock, the credits
belong to its target. Check both invitation paths when the original wallet is unknown.

**Incoming contact payments.** DIP15 orders your identity ID before the contact's. Both are
normal 256-bit DIP14 children. Enter distinct 32-byte big-endian IDs as Base58 without a checksum
or 64 hex digits. An ID with 28 leading zero bytes would trigger incompatible 32-bit behaviour
in Dash Core. Swapping the IDs cannot recover outgoing payments.

**Masternodes.** Registration in Dash Core takes the owner and voting addresses and the operator
public key. Verify that the original wallet actually used these paths. The operator uses the
dashbls BLS HD tree. The Evonode key follows hardened Ed25519 SLIP-10. Its node ID is the first
20 bytes of SHA-256 of the public key.

**Orchard.** The WASM interface checks the spending, full viewing, incoming and outgoing key
lengths (32, 96, 64 and 32 bytes respectively). The 43-byte address contains an 11-byte diversifier
and a 32-byte transmission key. Platform encodes `0x10` followed by those
bytes directly in Bech32m.

</details>

[Child wallets](../apps/key-derivation/docs/GUIDE.md#open-a-bip85-child-wallet) · [Silent Payments](../apps/key-derivation/docs/HELP.md#silent-payments) · [Multisig](reference/MULTISIG.md)
