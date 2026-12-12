// Helpers of the selective-build composition tests (selective-composition*.test.mjs,
// coin-module-composition.test.mjs and the release passports' tests): a build's selected coins and
// features as the composition reads them, the source a composition plugin generates for a module,
// and the libraries a page's release passport names.

/** The selection of `coins` and `features`, as parseToolFeatureOptions returns it. */
export const options = (coins, features = []) => ({
  coins,
  hasCoin: (coin) => coins.includes(coin),
  has: (feature) => features.includes(feature),
});

/** The source that a composition plugin (`plugin`) loads for the module `path`. */
export function composedSource(plugin, path) {
  let load;
  plugin.setup({
    onResolve() {},
    onLoad(_filter, callback) {
      load = callback;
    },
  });
  return load({ path }).contents;
}

/**
 * The text of a page's release passport (tooling/release-passports.mjs): what every build of the
 * tool names, then each part that a build may leave out, in the page's order.
 */
export function passportLines(page) {
  const paragraph = /<p class="field-note passport-dependencies">([\s\S]*?)<\/p>/u.exec(page)[1];
  const text = (html) =>
    html
      .replace(/<[^>]+>/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
  const part = /<span id="(?:[a-z]+-)?passport-[^"]+"\s*>([\s\S]*?)<\/span\s*>/gu;
  return [
    text(paragraph.replace(part, "")),
    ...[...paragraph.matchAll(part)].map(([, inner]) => text(inner)),
  ];
}
