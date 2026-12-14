// The full self-test of the Deriver, started only by the person: the startup checks again, with
// the slower known answers of the features (BIP38's scrypt, the BIP-322 library), then the
// self-tests that the installed features add here (MnemoCode's vectors). A feature whose own test
// takes minutes, such as MHFE's, leaves a note that names its tab instead. The button and the run
// are the passport's shared FullSelfTestControl.
import {
  FullSelfTestControl,
  FullSelfTestParts,
  type HeavyJobs,
  type SelfTestPart,
} from "@ckd/ui/full-self-test-control.js";

/** The parts and notes that the installed features add, run after the startup checks. */
export const fullSelfTestParts = new FullSelfTestParts();

/** The startup checks with the slower known answers, as the controller runs them. */
export type StartupChecks = () => Promise<{
  readonly checks: readonly string[];
  readonly durationMs: number;
}>;

/**
 * The Deriver's full self-test: the startup checks with the slower known answers first, then the
 * parts of the installed features. It runs as one of `jobs` where the build has Recover & Back Up,
 * so that it never runs beside an MHFE Argon2 job or another self-test.
 */
export function installFullSelfTest(
  startupChecks: StartupChecks,
  jobs?: HeavyJobs,
): FullSelfTestControl {
  const startup: SelfTestPart = async () =>
    (await startupChecks()).checks.map((name) => ({ name }));
  const plan = {
    get parts() {
      return [startup, ...fullSelfTestParts.parts];
    },
    get notes() {
      return fullSelfTestParts.notes;
    },
  };
  return FullSelfTestControl.install(document, "", plan, jobs);
}
