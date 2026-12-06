// Injective's account states from a REST gateway (cosmos-sdk.ts): inj1… accounts and the bank
// balance of inj, the denomination of 10^-18 INJ.
import { INJECTIVE_REST_FORM } from "../account-forms/injective-rest.js";
import { cosmosSdkProvider } from "./cosmos-sdk.js";

/** Injective's provider (api "injective-rest"). */
export const INJECTIVE_REST_PROVIDER = cosmosSdkProvider(INJECTIVE_REST_FORM, "inj");
