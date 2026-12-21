import { addDescriptorChecksum } from "@ckd/core/descriptor-checksum.js";
import type { AccountDescriptorExport } from "@ckd/core/types.js";

/** The key origin of a descriptor, [fingerprint/path] with h for hardened steps (BIP380). */
export function descriptorOrigin(fingerprint: string, accountPath: string): string {
  return `[${fingerprint}${accountPath.slice(1).replaceAll("'", "h")}]`;
}

/**
 * Account-level keys only; origin metadata is descriptive, not a second derivation.
 * @help format-descriptor
 */
export function accountDescriptorExport(options: {
  script: "pkh" | "sh-wpkh" | "wpkh" | "tr";
  fingerprint: string;
  accountPath: string;
  publicKey: string;
  privateKey: string;
  fileStem: string;
}): AccountDescriptorExport {
  const origin = descriptorOrigin(options.fingerprint, options.accountPath);
  const descriptors = (extendedKey: string): string =>
    [0, 1]
      .map((branch) => {
        const key = `${origin}${extendedKey}/${branch}/*`;
        const body =
          options.script === "sh-wpkh" ? `sh(wpkh(${key}))` : `${options.script}(${key})`;
        return addDescriptorChecksum(body);
      })
      .join("\n");
  return {
    accountPath: options.accountPath,
    publicText: descriptors(options.publicKey),
    privateText: descriptors(options.privateKey),
    fileStem: options.fileStem,
  };
}
