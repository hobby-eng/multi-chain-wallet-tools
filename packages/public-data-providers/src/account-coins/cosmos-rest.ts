// The Cosmos Hub's account states from a REST gateway (cosmos-sdk.ts): cosmos1… accounts and the
// bank balance of uatom, the micro-ATOM denomination.
import { COSMOS_REST_FORM } from "../account-forms/cosmos-rest.js";
import { cosmosSdkProvider } from "./cosmos-sdk.js";

/** The Cosmos Hub's provider (api "cosmos-rest"). */
export const COSMOS_REST_PROVIDER = cosmosSdkProvider(COSMOS_REST_FORM, "uatom");
