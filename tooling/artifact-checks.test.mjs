import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  assertDashFetchAllowlist,
  assertReviewedWorkers,
  assertScannerDashPage,
  assertTopBarTitle,
  assertTransportsRemoved,
  assertViewerDashPage,
} from "./artifact-checks.mjs";

const dash = JSON.parse(
  readFileSync(new URL("../packages/dash-network/src/dash-endpoints.json", import.meta.url)),
);
/** The allowlist module's list of the other transports, as a minified bundle carries it. */
const REMOVAL_LIST =
  '["XMLHttpRequest","WebSocket","WebSocketStream","EventSource","WebTransport","fetchLater","sendBeacon","RTCPeerConnection","webkitRTCPeerConnection"]';
const ALLOWLIST_MARKERS = [
  "The request was refused: its host is not one this build may contact.",
  `literalHostPorts:${JSON.stringify(dash.evonodePorts)}`,
  ...[dash.dashScan, dash.platformExplorer, dash.quorums].flatMap(Object.values),
];

/** A Dash bundle's text with its fetch allowlist installed before the Dash SDK's fetch glue. */
const allowlisted = [`var t=${REMOVAL_LIST}`, ...ALLOWLIST_MARKERS, "__wbg_fetch_1"].join(";");

describe("the fetch allowlist gate of a Dash page or worker bundle", () => {
  it("admits a bundle with the allowlist first, which names the other transports to remove them", () => {
    expect(() => assertDashFetchAllowlist(allowlisted, "Viewer page", 1)).not.toThrow();
  });

  // Listed here, apart from the gate's own list, so that a name dropped there fails here.
  it.each([
    "XMLHttpRequest",
    "WebSocket",
    "WebSocketStream",
    "EventSource",
    "WebTransport",
    "fetchLater",
    "sendBeacon",
    "RTCPeerConnection",
    "webkitRTCPeerConnection",
  ])("refuses a bundle that names %s outside the allowlist's list", (name) => {
    expect(() =>
      assertDashFetchAllowlist(`${allowlisted};self.${name}(u)`, "Viewer page", 1),
    ).toThrow(
      new RegExp(
        `Viewer page names a way to send outside its list of transports: (?:\\w+, )*${name}$`,
      ),
    );
  });

  it("refuses a bundle without the allowlist or its list of transports, or with it after the SDK's fetch", () => {
    expect(() => assertDashFetchAllowlist("__wbg_fetch_1", "Viewer page", 1)).toThrow(
      /lacks its fetch allowlist/u,
    );
    expect(() =>
      assertDashFetchAllowlist(allowlisted.replace(`var t=${REMOVAL_LIST}`, ""), "Viewer page", 1),
    ).toThrow(/list of transports 0 times, not 1/u);
    expect(() =>
      assertDashFetchAllowlist(`__wbg_fetch_0;${allowlisted}`, "Recovery Network Worker", 1),
    ).toThrow(/after the Dash SDK's fetch/u);
  });

  it("requires each copy of the list where a realm holds one, before the SDK's fetch", () => {
    // A second copy could name a transport where the gate does not look for one.
    const used = `${allowlisted};const l=${REMOVAL_LIST};new self[l[1]]("wss://host/")`;
    expect(() => assertDashFetchAllowlist(used, "Viewer page", 1)).toThrow(
      /list of transports 2 times, not 1/u,
    );
    // The Scanner holds two: the shell's and its Network Worker's; one alone is not enough.
    const scanner = `var s=${REMOVAL_LIST};${allowlisted}`;
    expect(() => assertDashFetchAllowlist(scanner, "Recovery Network Worker", 2)).not.toThrow();
    expect(() => assertDashFetchAllowlist(allowlisted, "Recovery Network Worker", 2)).toThrow(
      /list of transports 1 times, not 2/u,
    );
    const late = `${allowlisted.replace(`var t=${REMOVAL_LIST}`, "")};var u=${REMOVAL_LIST}`;
    expect(() => assertDashFetchAllowlist(late, "Viewer page", 1)).toThrow(
      /after the Dash SDK's fetch/u,
    );
    // The vault's list, which the shell carries with its document after the worker's SDK.
    const withVault = `${scanner};var v=${REMOVAL_LIST}`;
    expect(() =>
      assertDashFetchAllowlist(withVault, "Recovery Network Worker", 2, 1),
    ).not.toThrow();
    expect(() => assertDashFetchAllowlist(withVault, "Recovery Network Worker", 2)).toThrow(
      /list of transports 3 times, not 2/u,
    );
    expect(() => assertDashFetchAllowlist(withVault, "Recovery Network Worker", 3)).toThrow(
      /after the Dash SDK's fetch/u,
    );
  });
});

// The reviewed sources of the workers that the tools' own libraries start, written out here apart
// from the gate's own, as each bundle carries them.
const SDK_COMPILE_WORKER =
  "self.onmessage=async(event)=>{try{const data=event.data||{};let bytes=data.compressed;const compression=data.compression||null;if(!(bytes instanceof Uint8Array)){bytes=bytes?new Uint8Array(bytes):new Uint8Array();}if(compression){if(typeof Blob==='function'&&typeof Response==='function'&&typeof DecompressionStream==='function'){const res=new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(compression)));const buf=await res.arrayBuffer();bytes=new Uint8Array(buf);}else{throw new Error('DecompressionStream not available');}}const mod=await WebAssembly.compile(bytes);self.postMessage({ok:1,mod});}catch(err){self.postMessage({ok:0,err:String(err)})}}";
const SDK_WORKER = `new Worker(URL.createObjectURL(new Blob([${JSON.stringify(SDK_COMPILE_WORKER)}])))`;
const RUNTIME_CHECK_WORKER =
  'var w=`self.onmessage=function(event){if(event.data===${JSON.stringify(k)})self.postMessage(event.data);};`;new Worker(u,{name:"dash-key-tools-runtime-check"})';
const FFLATE_WORKER = `new Worker(URL.createObjectURL(new Blob([c+';addEventListener("error",function(e){e=e.error;postMessage({$e$:[e.message,e.code,e.stack]})})'])))`;
const NETWORK_WORKER = 'new Worker(r,{name:"wallet-discovery-public-network"})';
const VIEWER_WORKERS = ["the Evo SDK's compile worker", "the Dash runtime check's worker"];
/** The SDK's worker as the Scanner shell holds it, in the Network Worker's single-quoted code. */
const NESTED_SDK_WORKER = `'${SDK_WORKER.replaceAll("'", "\\'")}'`;

describe("the reviewed workers of a Dash page or worker bundle", () => {
  it("admits the Viewer's two workers, and the Scanner's with the SDK's quotes escaped in a string", () => {
    const viewer = [SDK_WORKER, RUNTIME_CHECK_WORKER].join(";");
    expect(() => assertReviewedWorkers(viewer, "Viewer page", VIEWER_WORKERS)).not.toThrow();
    const scanner = [NETWORK_WORKER, NESTED_SDK_WORKER].join(";");
    expect(() =>
      assertReviewedWorkers(scanner, "Discovery Scanner", [
        "the Evo SDK's compile worker",
        "the Scanner's Network Worker",
      ]),
    ).not.toThrow();
  });

  it("refuses a changed worker source, a missing one, another worker and fflate's worker wrapper", () => {
    const changed = SDK_WORKER.replace("WebAssembly.compile(bytes)", "fetch('https://host/')");
    for (const [code, reason] of [
      [[changed, RUNTIME_CHECK_WORKER].join(";"), /compile worker 0 times, not 1/u],
      [SDK_WORKER, /runtime check's worker 0 times, not 1/u],
      [
        [SDK_WORKER, RUNTIME_CHECK_WORKER, "new Worker(u)"].join(";"),
        /starts 3 workers, not the 2 reviewed ones/u,
      ],
      [
        [SDK_WORKER, RUNTIME_CHECK_WORKER, FFLATE_WORKER].join(";"),
        /fflate's worker wrapper 1 times, not 0/u,
      ],
    ])
      expect(() => assertReviewedWorkers(code, "Viewer page", VIEWER_WORKERS)).toThrow(reason);
  });

  it("checks a Dash build's Viewer page and Scanner page with their own lists", () => {
    const allowlist = [`var t=${REMOVAL_LIST}`, ...ALLOWLIST_MARKERS];
    const viewer = [...allowlist, SDK_WORKER, RUNTIME_CHECK_WORKER, "__wbg_fetch_1"].join(";");
    expect(() => assertViewerDashPage(viewer)).not.toThrow();
    expect(() => assertViewerDashPage(`${viewer};${FFLATE_WORKER}`)).toThrow(
      /fflate's worker wrapper 1 times, not 0/u,
    );
    const scanner = [
      `var s=${REMOVAL_LIST}`,
      ...allowlist,
      NETWORK_WORKER,
      NESTED_SDK_WORKER,
      "__wbg_fetch_1",
      `var v=${REMOVAL_LIST}`,
    ].join(";");
    expect(() => assertScannerDashPage(scanner)).not.toThrow();
    expect(() => assertScannerDashPage(viewer)).toThrow(/list of transports 1 times, not 3/u);
  });
});

describe("the transport removal of a page or frame that holds secrets", () => {
  it("admits its one list and no name outside it, and refuses a name outside or another count", () => {
    const page = `var t=${REMOVAL_LIST};start()`;
    expect(assertTransportsRemoved(page, "Standalone artifact", 1)).toBe("var t=;start()");
    expect(() =>
      assertTransportsRemoved(`${page};new RTCPeerConnection()`, "Standalone artifact", 1),
    ).toThrow(
      "Standalone artifact names a way to send outside its list of transports: RTCPeerConnection",
    );
    expect(() => assertTransportsRemoved(`${page};${page}`, "Standalone artifact", 1)).toThrow(
      /list of transports 2 times, not 1/u,
    );
    expect(() => assertTransportsRemoved("start()", "Standalone artifact", 1)).toThrow(
      /list of transports 0 times, not 1/u,
    );
  });
});

describe("the top bar title gate", () => {
  const profile = { brandName: "Multi-Chain Wallet Tools" };
  const tool = { name: "Key derivation" };
  const bar = '<h1 class="topbar-title">Multi-Chain Wallet Tools<span>/ Key derivation</span></h1>';

  it("reads a minified comparison with a variable named h1 as code, not as a heading", () => {
    const page = `${bar}<script>if(A<h1)throw new RangeError("x")</script>`;
    expect(() => assertTopBarTitle(page, profile, tool, "Page")).not.toThrow();
  });

  it("refuses a second heading", () => {
    expect(() => assertTopBarTitle(`${bar}<h1>Other</h1>`, profile, tool, "Page")).toThrow(
      /one heading/u,
    );
  });
});
