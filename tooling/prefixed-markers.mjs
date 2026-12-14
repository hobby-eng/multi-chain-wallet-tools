// The markers of a page template that a build replaces with one shared piece of markup, rendered
// for the ids of each place: `<!-- NAME: prefix -->`, where `prefix` begins every id of the piece.
// The MnemoCode wallet question (mnemocode-wallet-template.mjs) and the card settings
// (mnemocode-card-settings-template.mjs) are written once this way.

/**
 * `template` with each `<!-- name: prefix -->` replaced by `render(prefix)`. A prefix used twice
 * would give two elements one id, and a marker left over is malformed: both are refused, in the
 * words of `label`.
 */
export function expandPrefixedMarkers(template, { name, label, render }) {
  const pattern = new RegExp(`<!--\\s*${name}\\s*:\\s*([\\s\\S]*?)\\s*-->`, "gu");
  const prefixes = new Set();
  const rendered = template.replace(pattern, (_marker, value) => {
    const prefix = value.trim();
    const markup = render(prefix);
    if (prefixes.has(prefix)) throw new Error(`Duplicate ${label} prefix: ${prefix}.`);
    prefixes.add(prefix);
    return markup;
  });
  if (rendered.includes(name)) throw new Error(`Malformed ${label} marker.`);
  return rendered;
}
