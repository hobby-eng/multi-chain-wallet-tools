# MnemoCode WebAssembly

MnemoCode's own WebAssembly, vendored byte for byte from its canonical WASM archive: one file for each page (`generated/<edition>/<page>/`), each with its wasm-bindgen glue, its types and `modules.json`. `source.json` records the MnemoCode commit and version, the archive's SHA-256 and the SHA-256 of every file here; `LICENSE-MIT`, `LICENSE-APACHE`, `NOTICE` and `THIRD_PARTY_NOTICES.md` are MnemoCode's and ship with every release.

Follow the [update procedure](../../docs/dev/EXTENDING.md#updating-mnemocode) to import and check the
three profiles. For backup formats and usage, see [MnemoCode](https://github.com/hobby-eng/mnemocode).
