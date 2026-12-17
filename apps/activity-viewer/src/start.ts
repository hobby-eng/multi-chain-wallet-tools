import { ConcealedFields } from "@ckd/ui/concealed-fields.js";
import { BUILD_INFO } from "@ckd/build-info";
import { runBlobWorkerSelfTest } from "@ckd/dash-network/blob-worker-self-test.js";
import { DashEvoShieldedSource } from "@ckd/dash-network/dash-source.js";
import { queryPlatformAddressHistory } from "@ckd/dash-network/platform-address-history.js";
import { DashPlatformAddressSource } from "@ckd/dash-network/platform-address-source.js";
import { queryPlatformIdentityHistory } from "@ckd/dash-network/platform-identity-history.js";
import { DashPlatformIdentitySource } from "@ckd/dash-network/platform-identity-source.js";
import { normalizeIdentityLookupInput } from "@ckd/dash-network/identity-lookup-input.js";
import { assertPublicLookupInput } from "@ckd/secret-boundary/public-input-guard.js";
import { queryCoreAddress } from "@ckd/dash-network/public-address.js";
import { queryCoreTransaction } from "@ckd/dash-network/core-transaction-lookup.js";
import { downloadBlob, downloadText } from "@ckd/export/download.js";
import { ClearButtons } from "@ckd/ui/clear-buttons.js";
import { requireIdElement } from "@ckd/ui/dom.js";
import { HelpPopovers } from "@ckd/ui/help-popovers.js";
import { ThemeSwitch } from "@ckd/ui/theme-switch.js";
import { createActivityViewerController } from "./controller.js";
import { detectViewerInput } from "./detection.js";
import { createViewerExport, createViewerWorkbookExport } from "./export.js";
import { OrchardBoundaryClient } from "./orchard-boundary-client.js";
import { createActivityViewerView, type ActivityViewerView } from "./view.js";
import { runPublicInputGuardSelfTest } from "@ckd/secret-boundary/public-input-guard-self-test.js";

export function startActivityViewer(): ActivityViewerView {
  // Every concealed secret field holds dots only; the page keeps its text (AUD-036-SEC001).
  ConcealedFields.install(document);
  // The lookup fields and the Orchard scan live in the sandboxed boundary; the page fetches the
  // pool pages it asks for.
  const fields = OrchardBoundaryClient.attach(
    requireIdElement<HTMLIFrameElement>(document, "viewer-orchard-boundary", "Activity Viewer"),
    (network) => new DashEvoShieldedSource(network),
  );
  const view = createActivityViewerView(document, BUILD_INFO, fields);
  // The lookup fields live in the boundary's own document, which takes the chosen theme too.
  new ThemeSwitch().install(document, (theme) => fields.setTheme(theme));
  // The "?" beside a short note opens its explanation, as in the other tools.
  new HelpPopovers().install(document);
  // Clear all; the Dash queries and the external lookups register what it wipes. An edit in the
  // boundary's fields reaches the page as the boundary's notice, not as an input event; the notice
  // of the fields that Clear all emptied leaves the line as it is.
  const clearButtons = ClearButtons.install(document, { clearAll: "#clear-viewer" });
  fields.onInput(() => {
    if (fields.singleSummary() !== null || fields.batchSummary().lines > 0) clearButtons.forget();
  });
  const controller = createActivityViewerController(view, {
    DashPlatformAddressSource,
    DashPlatformIdentitySource,
    assertPublicLookupInput,
    detectViewerInput,
    createViewerExport,
    createViewerWorkbookExport,
    downloadBlob,
    downloadText,
    normalizeIdentityLookupInput,
    queryCoreAddress,
    queryCoreTransaction,
    queryPlatformAddressHistory,
    queryPlatformIdentityHistory,
    runBlobWorkerSelfTest,
    runPublicInputGuardSelfTest,
  });

  controller.start();
  return view;
}
