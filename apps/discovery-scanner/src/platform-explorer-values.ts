import { providerValues } from "@ckd/core/provider-values.js";
import { isPlatformExplorerTimestamp } from "@ckd/dash-network/platform-explorer.js";

const PLATFORM_EXPLORER_VALUES = providerValues("Platform Explorer");

export const {
  record: platformRecord,
  decimal: platformDecimal,
  unsignedInteger: platformUnsignedInteger,
} = PLATFORM_EXPLORER_VALUES;

/**
 * A date the index may leave out: null when absent, and refused unless in the index's ISO 8601
 * form, since the shared check admits any text that Date.parse reads (R64 L-2).
 */
export function platformTimestamp(value: unknown, context: string): string | null {
  const timestamp = PLATFORM_EXPLORER_VALUES.timestamp(value, context);
  if (timestamp !== null && !isPlatformExplorerTimestamp(timestamp))
    throw new Error(`Platform Explorer returned an invalid ${context}.`);
  return timestamp;
}

export function platformPageItems(
  value: unknown,
  context: string,
): { items: Record<string, unknown>[]; total: number } {
  const page = platformRecord(value, context);
  if (!Array.isArray(page.resultSet))
    throw new Error(`Platform Explorer ${context} omitted its result set.`);
  const items = page.resultSet.map((item) => platformRecord(item, `${context} item`));
  const pagination = platformRecord(page.pagination, `${context} pagination`);
  return { items, total: platformUnsignedInteger(pagination.total, `${context} total`) };
}

export function platformPageTimestamp(value: unknown, context: string): string | null {
  const { items } = platformPageItems(value, context);
  if (items.length === 0) return null;
  return platformTimestamp(items[0]?.timestamp, `${context} timestamp`);
}
