import type { Bip38Encryption } from "./bip38-encryptor.js";
import { Bip38ResultList } from "./bip38-result-list.js";

/** Encrypted keys, each with the address BIP38 hashed into it: nothing here is secret. */
export class Bip38EncryptionResults extends Bip38ResultList<Bip38Encryption> {
  protected readonly fallback = "encryptFailed";

  success(position: number, value: Bip38Encryption): void {
    this.card(`Encrypted key #${position}`, [
      this.row("Encrypted private key · BIP38", value.encryptedKey),
      ...this.addressRows(value),
      this.compressionRow(value.compressed),
    ]);
  }

  protected failureTitle(position: number): string {
    return `Key #${position} could not be encrypted`;
  }
}
