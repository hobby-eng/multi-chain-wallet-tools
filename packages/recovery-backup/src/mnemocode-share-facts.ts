// What the Shamir shares typed into Restore say of themselves before any restore: how many are
// read as members of one set, and how many of that set restore the phrase. MnemoCode reads a
// share's set, member and threshold when it reads a file of one (`readBackupFile`); its binding
// exports no reader of a share typed as text. So each share is read here as MnemoCode reads the
// QR image of one: its own `qrPng` of the text, read back by its own `readBackupFile`, the image
// wiped at once. A share pattern's legend line is read by `readStitchShareLegend`. Nothing here
// restores, repairs or decides; the restore does, in the worker.
import { mnemocode, type MnemoCodeBinding } from "./mnemocode-engine.js";
import { MnemoCodeInputAdmission } from "./mnemocode-input.js";
import { typedShares } from "./mnemocode-shares.js";
import { MAX_GROUP_MEMBERS } from "./sskr-limits.js";
import { MNEMOCODE_MARKS } from "./mnemocode-facts.js";

const MARKS = MNEMOCODE_MARKS;

/** What the shares typed say of themselves. */
export interface TypedShareFacts {
  /** The shares typed, one a line or apart by ;. */
  readonly typed: number;
  /** The different members read of the set most of them belong to. */
  readonly members: number;
  /** How many members of that set restore the phrase; none until a share is read. */
  readonly threshold: number | undefined;
  /** Whether the shares read belong to more than one set. */
  readonly sets: number;
  /** The shares that did not read as complete shares, such as those marked with ?. */
  readonly unread: number;
  /** Whether a share is marked with ?, * or |, which only the restore's search settles. */
  readonly marked: boolean;
  /** Whether more lines are typed than one set has shares, which are then not read here. */
  readonly tooMany: boolean;
}

/** One share's place in its set, as MnemoCode reads it; none for text that is no complete share. */
interface Member {
  readonly set: string;
  readonly member: number;
  readonly threshold: number;
}

/** The share `line` as MnemoCode reads the QR image of it, or its pattern's legend line. */
function memberOf(binding: MnemoCodeBinding, line: string): Member | undefined {
  try {
    using legend = binding.readStitchShareLegend(line);
    if (legend !== undefined)
      return { set: legend.set, member: legend.member, threshold: legend.threshold };
    const png = binding.qrPng(line);
    try {
      using file = binding.readBackupFile(png);
      const { shareSet, shareMember, shareThreshold } = file;
      if (shareSet === undefined || shareMember === undefined || shareThreshold === undefined)
        return undefined;
      return { set: shareSet, member: shareMember, threshold: shareThreshold };
    } finally {
      png.fill(0);
    }
  } catch {
    // Text that is no complete share: the restore names what is wrong with it.
    return undefined;
  }
}

/**
 * What the shares of `answer` say of themselves, for the live line of Restore and for starting the
 * restore once enough are there. Bounded as the restore bounds its answer.
 */
export function typedShareFacts(
  answer: string,
  binding: MnemoCodeBinding = mnemocode(),
): TypedShareFacts {
  MnemoCodeInputAdmission.assertSize(answer, "MnemoCode input");
  const lines = typedShares(answer);
  const marked = lines.some((line) => MARKS.test(line));
  // Each share read is a QR image drawn and read back: no more than one set's worth are read.
  if (lines.length > MAX_GROUP_MEMBERS)
    return {
      typed: lines.length,
      members: 0,
      threshold: undefined,
      sets: 0,
      unread: lines.length,
      marked,
      tooMany: true,
    };
  const read = lines.filter((line) => !MARKS.test(line)).map((line) => memberOf(binding, line));
  const members = new Map<string, Map<number, number>>();
  for (const share of read) {
    if (share === undefined) continue;
    const set = members.get(share.set) ?? new Map<number, number>();
    set.set(share.member, share.threshold);
    members.set(share.set, set);
  }
  let largest: Map<number, number> | undefined;
  for (const set of members.values()) if (set.size > (largest?.size ?? 0)) largest = set;
  return {
    typed: lines.length,
    members: largest?.size ?? 0,
    threshold: largest === undefined ? undefined : [...largest.values()][0],
    sets: members.size,
    unread: lines.length - read.filter((share) => share !== undefined).length,
    marked,
    tooMany: false,
  };
}

/** Whether the shares typed are enough to restore at once: complete, of one set, as many as needed. */
export function sharesComplete(facts: TypedShareFacts): boolean {
  return (
    facts.threshold !== undefined &&
    facts.sets === 1 &&
    facts.unread === 0 &&
    !facts.marked &&
    facts.members >= facts.threshold
  );
}

/** The live line of Restore: how many shares are there of those needed. */
export function shareCountLine(facts: TypedShareFacts): string {
  if (facts.typed === 0) return "";
  if (facts.tooMany)
    return `${facts.typed} typed, more than one set holds: Restore phrase reads them as they are.`;
  const parts =
    facts.threshold === undefined
      ? [`${facts.typed} typed; no complete share is read yet, so the set's threshold is unknown.`]
      : [`${facts.members} of the ${facts.threshold} shares needed are here.`];
  if (facts.sets > 1) parts.push("They belong to more than one set.");
  if (facts.marked)
    parts.push("Shares marked with ?, * or | are searched when you press Restore phrase.");
  else if (facts.unread > 0 && facts.threshold !== undefined)
    parts.push(
      `${facts.unread} ${facts.unread === 1 ? "does" : "do"} not read as a complete share yet.`,
    );
  return parts.join(" ");
}
