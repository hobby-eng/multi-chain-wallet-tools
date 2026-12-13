// Stand-in for type checking and tests. The build replaces this module with one that gives the
// MHFE panel the Wallet Matcher's search for the coins MHFE does not compare only where the build
// has the Wallet Matcher, and none otherwise (apps/key-derivation/scripts/build-key-derivation-html.mjs).
import { MhfeMatcherRoute } from "./recovery-mhfe-matcher-route.js";

export const mhfeMatcherRoute: typeof MhfeMatcherRoute | undefined = MhfeMatcherRoute;
