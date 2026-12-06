// The fetch of a page or worker that keeps `connect-src https:` because some of its hosts are found
// at run time (Dash Platform's evonodes). The wrapper refuses, before the request, every URL that is
// neither one of the build's fixed HTTPS origins nor a public IPv4-literal host on one of the
// build's literal-host ports, and sends every admitted request under PROVIDER_REQUEST_POLICY, so
// that a redirect cannot carry it to a host the check never saw. It guards the code that calls
// `fetch` (the application and its libraries, the Dash SDK among them). The realm's other ways to
// send are removed from the same realm (transport-removal.ts); what stays open, such as another
// realm's own globals, SECURITY.md lists.
import { PROVIDER_REQUEST_POLICY } from "./bounded-fetch.js";

/** What one build admits: exact HTTPS origins, and the ports of public IPv4-literal hosts. */
export interface FetchAllowlistSpec {
  readonly origins: readonly string[];
  readonly literalHostPorts: readonly number[];
}

/** The global scope whose `fetch` the allowlist replaces: a page's window or a worker's self. */
export interface FetchScope {
  fetch: typeof fetch;
}

/** A request the allowlist refused before it was sent; a TypeError, as a failed fetch is. */
export class FetchRefusedError extends TypeError {
  readonly code = "FETCH_REFUSED";

  constructor() {
    super("The request was refused: its host is not one this build may contact.");
    this.name = "FetchRefusedError";
  }
}

const HTTPS_DEFAULT_PORT = 443;
const IPV4_LITERAL = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/u;
/**
 * The IPv4 ranges that are not public unicast addresses (RFC 6890 and its successors): this host,
 * private networks, shared address space, loopback, link-local, protocol assignments, benchmarking,
 * documentation, multicast and the reserved block. An evonode is never in them.
 */
const NON_PUBLIC_IPV4: readonly (readonly [string, number])[] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
];

/** The 32-bit value of a dotted IPv4 address the URL parser produced, or undefined for a name. */
function ipv4Value(hostname: string): number | undefined {
  const octets = IPV4_LITERAL.exec(hostname)?.slice(1).map(Number);
  if (octets === undefined || octets.some((octet) => octet > 255)) return undefined;
  return octets.reduce((value, octet) => value * 256 + octet, 0);
}

function isPublicIpv4(hostname: string): boolean {
  const value = ipv4Value(hostname);
  if (value === undefined) return false;
  return NON_PUBLIC_IPV4.every(([base, bits]) => {
    const size = 2 ** (32 - bits);
    const start = ipv4Value(base) ?? 0;
    return value < start || value >= start + size;
  });
}

/** The hosts one build may contact through `fetch`, and the wrapper that holds `fetch` to them. */
export class FetchAllowlist {
  readonly #origins: ReadonlySet<string>;
  readonly #literalHostPorts: ReadonlySet<number>;

  constructor(spec: FetchAllowlistSpec) {
    for (const origin of spec.origins)
      if (!origin.startsWith("https://") || new URL(origin).origin !== origin)
        throw new Error(`The fetch allowlist takes exact HTTPS origins, not ${origin}.`);
    this.#origins = new Set(spec.origins);
    this.#literalHostPorts = new Set(spec.literalHostPorts);
  }

  /** Whether a request to `url` may be sent: a listed origin, or a public IPv4 host on a listed port. */
  admits(url: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return false; // A relative or malformed URL names no host this build lists.
    }
    if (parsed.protocol !== "https:" || parsed.username !== "" || parsed.password !== "")
      return false;
    if (this.#origins.has(parsed.origin)) return true;
    const port = parsed.port === "" ? HTTPS_DEFAULT_PORT : Number(parsed.port);
    return this.#literalHostPorts.has(port) && isPublicIpv4(parsed.hostname);
  }

  /**
   * Replaces `scope.fetch`: a refused URL rejects with FetchRefusedError and is never sent; an
   * admitted one is sent with PROVIDER_REQUEST_POLICY over the caller's settings. The request is
   * built once, as fetch would build it (relative URLs against the page's base included), and the
   * URL checked is the URL of exactly the request that is sent.
   */
  install(scope: FetchScope): void {
    const send = scope.fetch.bind(scope);
    scope.fetch = (input, init) => {
      let request: Request;
      try {
        request = new Request(input, { ...init, ...PROVIDER_REQUEST_POLICY });
      } catch {
        return Promise.reject(new FetchRefusedError());
      }
      if (!this.admits(request.url)) return Promise.reject(new FetchRefusedError());
      return send(request);
    };
  }
}
