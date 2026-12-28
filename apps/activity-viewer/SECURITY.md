# Activity Viewer security

## What goes online

A [provider](../../docs/PROVIDERS.md) sees the public identifiers you request, your IP address and
request timing. A token lookup can query several networks that accept the same address. A batch can
link accounts. The Demeter key goes only to Demeter.

Never paste a recovery phrase, passphrase or spending key. Input screening catches common private
formats but cannot recognise every secret. A raw 32-byte Orchard outgoing viewing key has the same
length as a spending key. Confirm the key type independently before using the advanced input.

## How viewing keys stay local

The Single and Batch fields, Orchard key decoder, WASM and trial decryption run in a sandboxed
frame. Its policy blocks ordinary network requests, workers and child frames. The frame removes
WebRTC from its own environment. Viewing keys stay in the frame.

- While you type, the outer page receives input classifications, counts and timing. These can
  reveal the approximate length of what you enter.
- When a lookup starts, the frame checks the complete input. It refuses more than 200 non-empty
  lines or 65,536 characters. The page receives validated public inputs, requested pool ranges,
  scan progress and matching records.
- The outer page can reach providers. A compromised page could imitate the form or initiate a
  lookup itself. The sandbox cannot make an untrusted page safe.

## When results are incomplete

- A failed startup or full self-test blocks queries. Cancelled and superseded requests must not
  restore old results.
- Indexed history can lag behind the network. Changing totals, repeated records and short pages
  can prevent a complete history. A proof of Platform state covers only the requested state.
- An Orchard scan needs the complete range from position zero through two proof-verified empty
  terminal reads. Its result also depends on the viewing key's capabilities.
- Treat [reports](docs/EXPORT_SCHEMA.md) as private. A report can tie identities, payments and
  addresses together even though it excludes the viewing key.
