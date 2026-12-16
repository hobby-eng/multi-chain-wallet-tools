// The removal of a realm's ways to send besides fetch: the global constructors and functions that
// `connect-src https:` admits, and WebRTC, which no CSP directive covers. A Dash build's pages and
// Network Worker, whose policy keeps `connect-src https:`, remove them with their fetch allowlist
// (build-fetch-allowlist.ts); the pages and frames that hold secrets, whose policy is
// `connect-src 'none'`, remove them too (remove-transports.ts), since WebRTC would stay open there.
// What stays open, another realm's own globals among it, SECURITY.md lists.
import UNLISTED_TRANSPORT_NAMES from "./unlisted-transports.json";

/**
 * The other ways a realm's own code can send that a fetch allowlist does not see, whether
 * `connect-src https:` admits them or no directive covers them (WebRTC's RTCPeerConnection and its
 * webkit alias): global constructors and functions, and `navigator.sendBeacon`. The artifact checks
 * read the same JSON (tooling/artifact-checks.mjs).
 */
const UNLISTED_TRANSPORTS: readonly string[] = UNLISTED_TRANSPORT_NAMES;

/**
 * Shows, on a page whose realm keeps something its tool removes before it starts, why the tool
 * does not start: the throw that follows ends the page's only script, which would otherwise leave
 * the reason in the console alone. A worker's realm has no document; the page that started it shows
 * its error.
 */
export function showStopped(
  scope: { document?: Pick<Document, "body" | "createElement"> },
  reason: string,
): void {
  const { document } = scope;
  if (document === undefined || document.body === null) return;
  const notice = document.createElement("p");
  notice.setAttribute("role", "alert");
  notice.textContent = `${reason} The tool does not start in this browser.`;
  document.body.replaceChildren(notice);
}

/**
 * Removes UNLISTED_TRANSPORTS from `scope`, a page's window, a frame's or a worker's self, and from
 * its navigator, so that no code of the realm reaches them there, by a name built at run time or
 * read from WebAssembly memory included (CORE-55). Throws when one stays, so that the realm does not
 * run with a transport it should not have; a page shows the reason first. Another realm's own (a new
 * frame's, a Blob worker's) stay.
 */
export function removeUnlistedTransports(scope: object): void {
  const global = scope as Record<string, unknown> & { navigator?: object; document?: Document };
  const navigatorPrototype =
    global.navigator === undefined
      ? null
      : (Object.getPrototypeOf(global.navigator) as object | null);
  for (const name of UNLISTED_TRANSPORTS) {
    Reflect.deleteProperty(global, name);
    if (navigatorPrototype !== null) Reflect.deleteProperty(navigatorPrototype, name);
  }
  const kept = UNLISTED_TRANSPORTS.filter(
    (name) => name in global || (global.navigator !== undefined && name in global.navigator),
  );
  if (kept.length === 0) return;
  const reason = `This browser keeps ways to send that this tool removes before it starts: ${kept.join(", ")}.`;
  showStopped(global, reason);
  throw new Error(reason);
}
