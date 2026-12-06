import { describe, expect, it } from "vitest";
import { removeUnlistedTransports } from "../src/transport-removal.js";

describe("the removal of the other transports from a realm", () => {
  /** A realm with every transport: a window's globals and a navigator whose prototype beacons. */
  function realm() {
    class FakeNavigator {
      sendBeacon(): boolean {
        return true;
      }
    }
    return {
      XMLHttpRequest: class {},
      WebSocket: class {},
      WebSocketStream: class {},
      EventSource: class {},
      WebTransport: class {},
      fetchLater: () => ({}),
      RTCPeerConnection: class {},
      webkitRTCPeerConnection: class {},
      navigator: new FakeNavigator(),
      fetch: async () => new Response(),
    } as Record<string, unknown> & { navigator: object };
  }

  it("removes every other transport, WebRTC's among them, and keeps fetch", () => {
    const scope = realm();
    removeUnlistedTransports(scope);
    for (const name of [
      "XMLHttpRequest",
      "WebSocket",
      "WebSocketStream",
      "EventSource",
      "WebTransport",
      "fetchLater",
      "RTCPeerConnection",
      "webkitRTCPeerConnection",
    ])
      expect(name in scope).toBe(false);
    expect("sendBeacon" in scope.navigator).toBe(false);
    expect(typeof scope.fetch).toBe("function");
  });

  it("refuses to leave a realm that keeps a transport it cannot remove", () => {
    const scope = realm();
    Object.defineProperty(scope, "WebSocket", { value: class {}, configurable: false });
    expect(() => removeUnlistedTransports(scope)).toThrow(
      "This browser keeps ways to send that this tool removes before it starts: WebSocket.",
    );
  });

  /** A page's document whose body records the notices shown, with each notice's attributes. */
  function pageDocument(body: "present" | null) {
    const shown: Array<{ attributes: Record<string, string>; text: string }> = [];
    const notice = { attributes: {} as Record<string, string>, textContent: "" };
    const document = {
      createElement: () => ({
        setAttribute: (name: string, value: string) => (notice.attributes[name] = value),
        set textContent(text: string) {
          notice.textContent = text;
        },
      }),
      body:
        body === null
          ? null
          : {
              replaceChildren: () =>
                shown.push({ attributes: { ...notice.attributes }, text: notice.textContent }),
            },
    };
    return { document, shown };
  }

  it("shows on a page that keeps a transport why its tool does not start, before it stops", () => {
    const { document, shown } = pageDocument("present");
    const scope = Object.assign(realm(), { document });
    Object.defineProperty(scope, "WebSocketStream", { value: class {}, configurable: false });
    expect(() => removeUnlistedTransports(scope)).toThrow(
      "This browser keeps ways to send that this tool removes before it starts: WebSocketStream.",
    );
    expect(shown).toEqual([
      {
        attributes: { role: "alert" },
        text: "This browser keeps ways to send that this tool removes before it starts: WebSocketStream. The tool does not start in this browser.",
      },
    ]);
  });

  it("stops a page without a body yet, showing nothing", () => {
    const { document, shown } = pageDocument(null);
    const scope = Object.assign(realm(), { document });
    Object.defineProperty(scope, "RTCPeerConnection", { value: class {}, configurable: false });
    expect(() => removeUnlistedTransports(scope)).toThrow(
      "This browser keeps ways to send that this tool removes before it starts: RTCPeerConnection.",
    );
    expect(shown).toEqual([]);
  });

  it("removes them from a worker's realm, whose navigator has no beacon", () => {
    const scope = { WebSocket: class {}, navigator: {} } as Record<string, unknown>;
    removeUnlistedTransports(scope);
    expect("WebSocket" in scope).toBe(false);
  });
});
