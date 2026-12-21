/**
 * The report of a self-test that passed: the checks it ran and its duration in milliseconds. A
 * failed self-test throws instead.
 */
export interface CryptoSelfTestReport {
  passed: true;
  checks: string[];
  durationMs: number;
}
