interface BuildInfo {
  version: string;
  releaseDate: string;
  fingerprint: string;
  checksumFile: string;
  profile: "multi-chain" | "dash-community";
  edition: "Multi-Chain Edition" | "Dash Community Edition";
  /** The GitHub repository, as owner/name, whose Releases publish this edition. */
  releaseRepository: "hobby-eng/multi-chain-wallet-tools" | "hobby-eng/dash-wallet-tools";
  coins?: readonly string[];
  features?: readonly string[];
}

declare const __BUILD_INFO__: BuildInfo;

/**
 * The facts of this build that the build script writes in: version, release date, fingerprint,
 * checksum file, edition and repository, and the coins and features of a selective build.
 */
export const BUILD_INFO: BuildInfo = __BUILD_INFO__;
