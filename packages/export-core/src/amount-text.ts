// The one way the tools write a coin amount for a person to read (CORE-10): the whole part grouped
// by thousands with "," and the fraction after ".", whatever the browser's locale. Grouping by the
// locale beside a fixed "." would write 1,234 and 1.234 alike as "1.234" where the locale groups
// with "." (de, es, it, nl, pt-BR and others) (0.1.5 Viewer review M-1).
import { AtomicAmount } from "@ckd/core/atomic-amount.js";

/** The locale whose grouping (",") matches the fixed decimal point (".") of every shown amount. */
const AMOUNT_LOCALE = "en-US";

/** How a shown amount marks its sign: "+" before a positive one, and the text of a minus. */
export interface AmountSign {
  readonly signed?: boolean;
  readonly negativeSign?: string;
}

/**
 * `atomic` atomic units as whole units of `decimals` decimal places (0 to 30), grouped as
 * 1,234.5 with trailing zeros of the fraction dropped; exact at any size, since the integer never
 * becomes a floating-point number. Fails as AtomicAmount does on decimals out of range.
 */
export function groupedAmount(atomic: bigint, decimals: number, sign: AmountSign = {}): string {
  return AtomicAmount.format(atomic, decimals, {
    ...sign,
    whole: (value) => value.toLocaleString(AMOUNT_LOCALE),
  });
}
