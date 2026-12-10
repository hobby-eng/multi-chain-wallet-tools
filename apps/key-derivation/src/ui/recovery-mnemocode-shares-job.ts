// A restore or a repair of Shamir shares in MnemoCode's worker, as Restore, Forgotten's share
// repair and Re-encode from shares run it: the job's progress, a question that the next press
// answers ("Search anyway"), the lines every outcome says, and a trouble on the status line.
import type { Stop } from "@ckd/recovery-backup/mnemocode-shares.js";
import type { MnemoCodeSearchRequest } from "../workers/mnemocode-search-worker.js";
import { ShareResultView } from "./recovery-mnemocode-share-result-view.js";
import type { MnemoCodeWorkerJob } from "./recovery-mnemocode-worker-job.js";

/** A restore or a repair, as the worker takes it. */
export type MnemoCodeSharesRequest = Extract<
  MnemoCodeSearchRequest,
  { type: "restore" | "repair" }
>;

/** Keep each operation's optional fields when omitting the factor added by the job. */
type WithoutJobFactors<Request> = Request extends unknown ? Omit<Request, "confirmed"> : never;

const grouped = (count: number): string => count.toLocaleString("en-US");

/**
 * Runs a restore or a repair of shares for the `inputs` given, and settles what every outcome
 * says: its lines under `result`, a question that the next press answers ("Search anyway"), and a
 * trouble on the status line. Only a result comes back; undefined for everything else.
 */
export async function runSharesJob<
  Outcome extends { readonly kind: string; readonly lines: readonly string[] },
>(
  job: MnemoCodeWorkerJob<MnemoCodeSharesRequest, Outcome | Stop>,
  request: WithoutJobFactors<MnemoCodeSharesRequest>,
  inputs: string,
  elements: { readonly status: HTMLElement; readonly result: HTMLElement },
): Promise<Exclude<Outcome, Stop> | undefined> {
  const { status, result } = elements;
  const done = await job.run(
    { ...request, confirmed: job.confirmed(inputs) } as MnemoCodeSharesRequest,
    (progress, elapsed) =>
      `Searching · ${grouped(progress.checked)} of ${grouped(progress.total)} · ${elapsed} elapsed`,
    "Reading the shares.",
  );
  if (done === undefined) return undefined;
  status.textContent = `Done in ${done.elapsed}.`;
  const outcome = done.outcome;
  result.append(...ShareResultView.notes(outcome.lines));
  if (outcome.kind === "question") {
    job.ask((outcome as Extract<Stop, { kind: "question" }>).question, inputs);
    return undefined;
  }
  job.revise();
  if (outcome.kind === "trouble") {
    status.classList.add("warning");
    status.textContent = (outcome as Extract<Stop, { kind: "trouble" }>).message;
    return undefined;
  }
  // Questions/trouble were handled above; the common worker owner already discarded stops.
  return outcome as typeof outcome & Exclude<Outcome, Stop>;
}
