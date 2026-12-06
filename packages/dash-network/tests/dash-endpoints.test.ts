import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import DASH_ENDPOINTS from "../src/dash-endpoints.json";
import { PLATFORM_EXPLORER_ENDPOINTS } from "../src/platform-explorer.js";
import { DASHSCAN_ENDPOINTS } from "../src/public-address.js";

// The raw WebAssembly of the pinned Dash SDK, the same build its compressed bundle carries.
const SDK_WASM = fileURLToPath(
  new URL(
    "../../../node_modules/.pnpm/node_modules/@dashevo/wasm-sdk/dist/raw/wasm_sdk_bg.wasm",
    import.meta.url,
  ),
);

it("names the quorum hosts that the pinned Dash SDK asks for its evonode list", () => {
  const sdk = readFileSync(SDK_WASM).toString("latin1");
  expect(DASH_ENDPOINTS.quorums).toEqual({
    mainnet: "https://quorums.mainnet.networks.dash.org",
    testnet: "https://quorums.testnet.networks.dash.org",
  });
  for (const origin of Object.values(DASH_ENDPOINTS.quorums)) expect(sdk).toContain(origin);
});

it("gives the Core and Platform lookups their providers from the one endpoint table", () => {
  expect(DASHSCAN_ENDPOINTS).toEqual({
    mainnet: "https://dashscan.pshenmic.dev",
    testnet: "https://testnet.dashscan.pshenmic.dev",
  });
  expect(PLATFORM_EXPLORER_ENDPOINTS).toEqual({
    mainnet: "https://platform-explorer.pshenmic.dev",
    testnet: "https://testnet.platform-explorer.pshenmic.dev",
  });
  // Dash Platform's HTTPS gateway ports: 443 on mainnet evonodes, 1443 on testnet ones.
  expect(DASH_ENDPOINTS.evonodePorts).toEqual([443, 1443]);
});
