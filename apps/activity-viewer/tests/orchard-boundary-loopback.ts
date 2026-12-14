// The Orchard boundary without its document: the real session, runtime, client and network side,
// joined by in-memory MessageChannels as the frame and the page join them, with fake library code.
// Every message on both ports is recorded, so that a test can show what crosses.
import type { ShieldedPageSource, ViewerNetwork } from "@ckd/dash-network/types.js";
import { FieldValues } from "../src/field-values.js";
import type { LookupForm } from "../src/lookup-input.js";
import { OrchardBoundaryClient } from "../src/orchard-boundary-client.js";
import { readPageCommand } from "../src/orchard-boundary-protocol.js";
import {
  networkPortPages,
  OrchardBoundaryRuntime,
  type OrchardRuntimeDependencies,
} from "../src/orchard-boundary-runtime.js";
import { OrchardBoundarySession } from "../src/orchard-boundary-session.js";

/** The text of the boundary's two fields, which a test types into. */
export interface LoopbackFieldText {
  single: string;
  batch: string;
}

export interface OrchardLoopback {
  readonly client: OrchardBoundaryClient;
  /** Every message posted on the control and network ports, in order. */
  readonly messages: unknown[];
  /** Types `text` into a field, as the person would, and lets the page see it. */
  type(field: keyof LoopbackFieldText, text: string): void;
  close(): void;
}

/** The loopback's Orchard known answers, at start and when the page asks again: one that passes. */
const FIXTURE_SELF_TEST: OrchardRuntimeDependencies["runOrchardRuntimeSelfTest"] = () => ({
  passed: true,
  checks: ["Orchard boundary fixture"],
  durationMs: 0,
});

/**
 * The boundary over `text` with the library code `dependencies`, the pool pages of `createSource`,
 * and `forms`, the lookup checks of the coins besides Dash that its build composes. Its Orchard
 * known answers are FIXTURE_SELF_TEST unless `dependencies` give their own.
 */
export function orchardLoopback(
  text: LoopbackFieldText,
  dependencies: Omit<OrchardRuntimeDependencies, "fetchPage" | "runOrchardRuntimeSelfTest"> &
    Partial<Pick<OrchardRuntimeDependencies, "runOrchardRuntimeSelfTest">>,
  createSource: (network: ViewerNetwork) => ShieldedPageSource,
  forms: readonly LookupForm[] = [],
): OrchardLoopback {
  const control = new MessageChannel();
  const network = new MessageChannel();
  const messages: unknown[] = [];
  const ports = [control.port1, control.port2, network.port1, network.port2];
  for (const port of ports) {
    const post = port.postMessage.bind(port);
    (port as { postMessage(message: unknown): void }).postMessage = (message: unknown) => {
      messages.push(message);
      post(message);
    };
  }
  const runtime = new OrchardBoundaryRuntime({
    runOrchardRuntimeSelfTest: FIXTURE_SELF_TEST,
    ...dependencies,
    fetchPage: networkPortPages(network.port2),
  });
  const session = new OrchardBoundarySession(
    {
      single: () => text.single,
      batch: () => text.batch,
      clear: () => {
        text.single = "";
        text.batch = "";
      },
      present: () => {},
    },
    runtime,
    new FieldValues(forms),
    (event) => control.port2.postMessage(event),
  );
  control.port2.addEventListener("message", (event: MessageEvent<unknown>) => {
    void session.handle(readPageCommand(event.data));
  });
  control.port2.start();
  // The startup report, as the frame posts it once the page attaches.
  control.port2.postMessage({ type: "self-test", ...runtime.selfTest() });
  const client = new OrchardBoundaryClient(control.port1, network.port1, createSource);
  // The frame's page names the route at attach; the loopback has no handshake, so the client's
  // first route is the page's default: Dash's Auto detection on Mainnet.
  client.selectDashType("auto", "mainnet");
  return {
    client,
    messages,
    type(field, value) {
      text[field] = value;
      session.publishInput();
    },
    close() {
      for (const port of ports) port.close();
    },
  };
}
