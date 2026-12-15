// The build line at the end of every tool's footer, written the same in every tool.

/** The build facts the line names. */
export interface BuildFooterFacts {
  readonly version: string;
  readonly releaseDate: string;
  readonly fingerprint: string;
}

/** How many hexadecimal digits of the source/build fingerprint the line shows. */
const FINGERPRINT_DIGITS = 16;

/** "Build 0.2.0 · 2026-10-01 · 81d903680a0919b2…": the passport holds the whole fingerprint. */
export function buildFooterText(facts: BuildFooterFacts): string {
  return `Build ${facts.version} · ${facts.releaseDate} · ${facts.fingerprint.slice(0, FINGERPRINT_DIGITS)}…`;
}
