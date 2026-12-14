/** The page's library code: public lookups, exports and self-tests; Orchard work is the boundary's. */
export interface ActivityViewerDependencies {
  DashPlatformAddressSource: typeof import("@ckd/dash-network/platform-address-source.js").DashPlatformAddressSource;
  DashPlatformIdentitySource: typeof import("@ckd/dash-network/platform-identity-source.js").DashPlatformIdentitySource;
  assertPublicLookupInput: typeof import("@ckd/secret-boundary/public-input-guard.js").assertPublicLookupInput;
  detectViewerInput: typeof import("./detection.js").detectViewerInput;
  createViewerExport: typeof import("./export.js").createViewerExport;
  createViewerWorkbookExport: typeof import("./export.js").createViewerWorkbookExport;
  downloadBlob: typeof import("@ckd/export/download.js").downloadBlob;
  downloadText: typeof import("@ckd/export/download.js").downloadText;
  normalizeIdentityLookupInput: typeof import("@ckd/dash-network/identity-lookup-input.js").normalizeIdentityLookupInput;
  queryCoreAddress: typeof import("@ckd/dash-network/public-address.js").queryCoreAddress;
  queryCoreTransaction: typeof import("@ckd/dash-network/core-transaction-lookup.js").queryCoreTransaction;
  queryPlatformAddressHistory: typeof import("@ckd/dash-network/platform-address-history.js").queryPlatformAddressHistory;
  queryPlatformIdentityHistory: typeof import("@ckd/dash-network/platform-identity-history.js").queryPlatformIdentityHistory;
  runBlobWorkerSelfTest: typeof import("@ckd/dash-network/blob-worker-self-test.js").runBlobWorkerSelfTest;
  runPublicInputGuardSelfTest: typeof import("@ckd/secret-boundary/public-input-guard-self-test.js").runPublicInputGuardSelfTest;
}
