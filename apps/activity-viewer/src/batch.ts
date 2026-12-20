// @help viewer-query-mode
import { textLines } from "@ckd/core/text-lines.js";
import {
  exceedsScreenedText,
  SCREENED_TEXT_MAX_CHARACTERS,
  SCREENED_TEXT_MAX_LINES,
} from "@ckd/secret-boundary/public-input-guard.js";
export interface ViewerBatchInput {
  id: string;
  line: number;
  value: string;
}
import { parseConcurrency } from "@ckd/core/validation.js";

/** The id of a batch input: this prefix and its number, from 1, among the distinct lines. */
const BATCH_ID_PREFIX = "query-";

/** The number of the batch input whose id is `id`. */
export function batchInputNumber(id: string): number {
  return Number(id.replace(/\D/gu, ""));
}

/** Orders results and refusals of a batch as their inputs were entered. */
export function byInputLine(left: { id: string }, right: { id: string }): number {
  return batchInputNumber(left.id) - batchInputNumber(right.id);
}

/**
 * The distinct non-empty lines of a batch, numbered from 1, each with its line. Lines that
 * `canonical` writes the same way are one lookup, kept as first typed: a lookup that reads one
 * value in several spellings (Dash's hash lookups) passes its canonical form, and by default each
 * line counts as typed.
 */
export function distinctViewerBatchInputs(
  value: string,
  canonical: (line: string) => string = (line) => line,
): ViewerBatchInput[] {
  const seen = new Set<string>();
  const inputs: ViewerBatchInput[] = [];
  textLines(value).forEach((line, lineIndex) => {
    const trimmed = line.trim();
    if (trimmed.length === 0) return;
    const key = canonical(trimmed);
    if (seen.has(key)) return;
    seen.add(key);
    inputs.push({
      id: `${BATCH_ID_PREFIX}${inputs.length + 1}`,
      line: lineIndex + 1,
      value: trimmed,
    });
  });
  return inputs;
}

/**
 * The most distinct lines one batch takes (CORE-50): each public line is a lookup, and the Orchard
 * boundary opens every viewing key of a batch at once.
 */
export const VIEWER_BATCH_MAX_INPUTS = 100;

/** Refuses a batch of more than VIEWER_BATCH_MAX_INPUTS distinct lines (`count`). */
export function assertBatchWithinLimit(count: number): void {
  if (count > VIEWER_BATCH_MAX_INPUTS)
    throw new Error(
      `A batch takes at most ${VIEWER_BATCH_MAX_INPUTS} distinct lines. Split it into several batches.`,
    );
}

/**
 * Refuses the text of a lookup's field (`scope`) that is longer than the screen for private material
 * reads (exceedsScreenedText), before the screen: in a batch more characters or non-empty lines,
 * repeated lines and notes included, than a screened text may hold, and a single value of more
 * characters. The refusal does not repeat the text.
 */
export function assertLookupTextSize(text: string, scope: "single" | "batch"): void {
  const characters = SCREENED_TEXT_MAX_CHARACTERS.toLocaleString("en-US");
  if (scope === "single") {
    if (text.length > SCREENED_TEXT_MAX_CHARACTERS)
      throw new Error(`A lookup value takes at most ${characters} characters.`);
    return;
  }
  if (exceedsScreenedText(text))
    throw new Error(
      `A batch takes at most ${VIEWER_BATCH_MAX_INPUTS} distinct lines, ${SCREENED_TEXT_MAX_LINES} lines in all and ${characters} characters. Split it into several batches.`,
    );
}

/** Refuses an empty batch, and one of more than VIEWER_BATCH_MAX_INPUTS distinct lines. */
export function assertBatchSize<T>(inputs: readonly T[]): readonly T[] {
  if (inputs.length === 0) throw new Error("Enter at least one lookup value in batch mode.");
  assertBatchWithinLimit(inputs.length);
  return inputs;
}

export function parseViewerConcurrency(value: string): number {
  return parseConcurrency(value, "Batch concurrency");
}

export async function mapViewerBatchTasks<T, R>(
  items: readonly T[],
  concurrency: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const limit = parseViewerConcurrency(String(concurrency));
  const results = Array.from<PromiseSettledResult<R> | undefined>({ length: items.length });
  let nextIndex = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      const item = items[index];
      if (item === undefined) {
        results[index] = {
          status: "rejected",
          reason: new Error("Batch input changed while running."),
        };
        continue;
      }
      try {
        results[index] = { status: "fulfilled", value: await task(item, index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results.map(
    (result) =>
      result ?? {
        status: "rejected",
        reason: new Error("Batch query did not produce a result."),
      },
  );
}
