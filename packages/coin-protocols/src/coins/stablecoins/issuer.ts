// What the tools say of a stablecoin on a network where its issuer does not mint it: a copy that
// another company mints against tokens it holds and redeems itself, such as Binance-Peg USDT on BNB
// Smart Chain. The Deriver's token entries, the Activity Viewer's results and the Discovery
// Scanner's notes say it in these words.

/**
 * The notice of a copy minted by `networkIssuer` rather than by the token's own `tokenIssuer`, or
 * undefined where the token's issuer mints it on the network itself. A `subject`, such as "USDT on
 * BNB Chain", names the token where the text around the notice names several.
 */
export function issuerNotice(
  tokenIssuer: string,
  networkIssuer: string,
  subject?: string,
): string | undefined {
  if (networkIssuer === tokenIssuer) return undefined;
  const claim =
    subject === undefined
      ? `Not issued by ${tokenIssuer}`
      : `${subject} is not issued by ${tokenIssuer}`;
  return `${claim}: ${networkIssuer} mints it against tokens it holds, and only ${networkIssuer} redeems it.`;
}
