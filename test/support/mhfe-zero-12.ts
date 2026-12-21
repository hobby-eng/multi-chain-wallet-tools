/**
 * MHFE's published zero-12 vector of suite MHFE-BIP39-256-EXPERIMENTAL-3, public test data: the
 * 24-word container of the public BIP39 test phrase under a public test password at the suite
 * defaults, the master key fingerprints of the phrase and of the container read as a wallet of its
 * own, and the container's four repair words. tooling/verify-mhfe-vector.mjs checks each against
 * the vendored package; tests and browser cases take them from here.
 */
export const MHFE_ZERO_12 = Object.freeze({
  phrase:
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
  password: "public test password",
  container:
    "donate stove tower picnic iron rescue trick shrimp roof rib home cigar bag pledge also nerve cycle famous provide heart ahead chunk caution peace",
  phraseFingerprint: "73c5da0a",
  containerFingerprint: "487a156e",
  repairWords: "shaft pupil patient jewel",
});
