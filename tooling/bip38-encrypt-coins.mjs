// The Deriver's coins whose P2PKH keys BIP38 encrypts, from which a build composes the page's list
// of results that offer encryption and the worker's encrypter with its known answers. Each coin's
// binding (apps/key-derivation/src/workers/bip38-<coin>.ts) comes only with the coin.
import { resolve } from "node:path";

/** coin id → its P2PKH results and the export of its binding. */
export const BIP38_ENCRYPT_COINS = Object.freeze({
  bitcoin: { name: "Bitcoin", resultIds: ["bitcoin-legacy"], symbol: "BITCOIN_BIP38" },
  dash: {
    name: "Dash",
    resultIds: ["dash-core", "dash-legacy-mobile", "dash-core-coinjoin"],
    symbol: "DASH_BIP38",
  },
  litecoin: { name: "Litecoin", resultIds: ["litecoin-legacy"], symbol: "LITECOIN_BIP38" },
  dogecoin: { name: "Dogecoin", resultIds: ["dogecoin"], symbol: "DOGECOIN_BIP38" },
  "bitcoin-cash": {
    name: "Bitcoin Cash",
    resultIds: ["bitcoin-cash", "bitcoin-cash-coin-type-0"],
    symbol: "BITCOIN_CASH_BIP38",
  },
});

/** The coins BIP38 encryption serves, by name, as a refusal lists them: "A, B or C". */
export function bip38CoinNames() {
  const names = Object.values(BIP38_ENCRYPT_COINS).map(({ name }) => name);
  return `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
}

/** The module of a coin's binding, as a path from the repository root. */
export const bip38BindingModule = (coin) => `apps/key-derivation/src/workers/bip38-${coin}.ts`;

/** The BIP38 coins of a build, by `hasCoin`. */
const selected = (hasCoin) => Object.keys(BIP38_ENCRYPT_COINS).filter((coin) => hasCoin(coin));

/** The results whose keys the build's page offers to encrypt. */
export function bip38ResultIds(hasCoin) {
  return selected(hasCoin).flatMap((coin) => BIP38_ENCRYPT_COINS[coin].resultIds);
}

/**
 * The worker entry's lines for BIP38 encryption: the imports, the encrypter of the build's coins,
 * its function and its full self-test.
 */
export function bip38WorkerEntry(root, hasCoin) {
  const coins = selected(hasCoin);
  const module = (file) => JSON.stringify(resolve(root, "apps/key-derivation/src/workers", file));
  return {
    imports: [
      `import { Bip38Encrypter } from ${module("bip38-encrypter.ts")};`,
      `import { bip38FullSelfTest } from ${module("bip38-self-test.ts")};`,
      ...coins.map(
        (coin) =>
          `import { ${BIP38_ENCRYPT_COINS[coin].symbol} } from ${JSON.stringify(resolve(root, bip38BindingModule(coin)))};`,
      ),
    ],
    prelude: [
      `const bip38 = new Bip38Encrypter([${coins
        .map(
          (coin) =>
            `[${BIP38_ENCRYPT_COINS[coin].symbol}, ${JSON.stringify(BIP38_ENCRYPT_COINS[coin].resultIds)}]`,
        )
        .join(", ")}]);`,
      `const runBip38FullSelfTest = bip38FullSelfTest(bip38);`,
    ],
    property: "encryptDerivedP2pkhKey: bip38.encrypt",
    fullSelfTest: "runBip38FullSelfTest",
  };
}
