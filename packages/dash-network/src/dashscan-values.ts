// The checks of single values in DashScan's answers, shared by its transaction and masternode
// readers: each value is null where DashScan leaves it out, and any other form is refused with the
// caller's error, so that no unchecked provider text is shown.
import { requireRecord } from "@ckd/core/records.js";
import { validateCoreAddress } from "./address-forms.js";
import { DASHSCAN_HTTP } from "./dashscan-index.js";
import { isPlatformExplorerTimestamp } from "./platform-explorer.js";
import type { ViewerNetwork } from "./types.js";

/** The refusal a reader raises for a value in the wrong form. */
export type DashScanValueError = () => Error;

const HASH_HEX = /^[0-9a-f]{64}$/u;

/** `value` as a record, or the refusal `error`. */
export function dashScanRecord(value: unknown, error: DashScanValueError): Record<string, unknown> {
  try {
    return requireRecord(value, "");
  } catch {
    throw error();
  }
}

/** A 32-byte hash in lower case. */
export function dashScanHash(value: unknown, error: DashScanValueError): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !HASH_HEX.test(value.toLowerCase())) throw error();
  return value.toLowerCase();
}

/** A non-negative safe integer up to `maximum`. */
export function dashScanInteger(
  value: unknown,
  error: DashScanValueError,
  maximum = Number.MAX_SAFE_INTEGER,
): number | null {
  if (value === null || value === undefined) return null;
  const read = DASHSCAN_HTTP.optionalInteger(value);
  if (read === null || read > maximum) throw error();
  return read;
}

/** A Core address of `network`; an empty text counts as left out. */
export function dashScanAddress(
  value: unknown,
  network: ViewerNetwork,
  error: DashScanValueError,
): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") throw error();
  try {
    return validateCoreAddress(value, network);
  } catch {
    throw error();
  }
}

/**
 * A time in milliseconds from DashScan's ISO 8601 date, the same form as Platform Explorer's: a
 * bare Date.parse would also read free text around a date. The epoch reads as no date.
 */
export function dashScanDate(value: unknown, error: DashScanValueError): number | null {
  if (value === null || value === undefined) return null;
  if (!isPlatformExplorerTimestamp(value)) throw error();
  const time = Date.parse(value);
  return time > 0 ? time : null;
}

const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/u;
/** IPv6 text, which holds a colon; an IPv4-mapped address (::ffff:1.2.3.4) included. */
const IPV6 = /^(?=[0-9a-f.]*:)[0-9a-f:.]{2,45}$/iu;
/** The largest port number. */
export const MAX_PORT = 65_535;
const SERVICE_TEXT = /^(.+):(\d{1,5})$/u;

/** The service address of `ip` and `port` as Dash Core writes it, IPv6 in brackets; null for another `ip`. */
export function dashScanService(ip: string, port: number): string | null {
  if (port > MAX_PORT) return null;
  if (IPV4.test(ip)) return `${ip}:${port}`;
  return IPV6.test(ip) ? `[${ip}]:${port}` : null;
}

/** Whether `text` is a service address in the form dashScanService writes. */
export function isDashScanService(text: string): boolean {
  const [, host, port] = SERVICE_TEXT.exec(text) ?? [];
  if (host === undefined || port === undefined) return false;
  const ip = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  return dashScanService(ip, Number(port)) === text;
}
