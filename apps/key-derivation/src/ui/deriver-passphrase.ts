// The BIP39 passphrase of Generate & Derive is one line. Its field is a password input, and such an
// input drops every CR and LF from a value it is given (the HTML value sanitization of password
// fields), so a passphrase with a line break would open another wallet there than the one a
// recovery checked. Every route into that field refuses such a passphrase by this one rule: the
// MnemoCode wallet field before a search, a restored envelope before it offers the handoff, and the
// handoff itself (AUD-039-API001).

/** The characters a password input removes from its value. */
const LINE_BREAK = /[\r\n]/u;

/** A BIP39 passphrase with a line break, which Generate & Derive cannot take unchanged. */
export class PassphraseLineBreakError extends Error {
  readonly code = "passphrase.line-break";

  constructor() {
    super(
      "The BIP39 passphrase contains a line break. Remove it: Generate & Derive takes a passphrase " +
        "on one line, so a passphrase with a break would open a different wallet there.",
    );
    this.name = "PassphraseLineBreakError";
  }
}

/** Whether Generate & Derive can take `passphrase` unchanged: it holds no CR and no LF. */
export function isOneLinePassphrase(passphrase: string): boolean {
  return !LINE_BREAK.test(passphrase);
}

/** `passphrase` itself; one with a CR or LF is refused with PassphraseLineBreakError. */
export function oneLinePassphrase(passphrase: string): string {
  if (!isOneLinePassphrase(passphrase)) throw new PassphraseLineBreakError();
  return passphrase;
}
