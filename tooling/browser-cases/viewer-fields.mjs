/**
 * The Viewer's lookup field `id`: inside the Orchard boundary frame of a build with Dash, in the page
 * of an address-only build.
 */
export async function viewerField(page, id = "full-viewing-key") {
  return (await page.locator("#viewer-orchard-boundary").count()) > 0
    ? page.frameLocator("#viewer-orchard-boundary").locator(`#${id}`)
    : page.locator(`#${id}`);
}
