// Reading a concealed secret in a browser case. A concealed output holds no text until its Show
// button reveals it (AUD-035-SEC001), so a case reads it as a person does: Show, read, Hide.

/**
 * What `read` gives while the Show button `toggle` reveals it; the button is clicked again after,
 * so that the page stays as the case left it. Its name turns from Show to Hide, so both clicks go
 * to the one element that `toggle` found first, however the case located it.
 */
export async function shownSecret(toggle, read) {
  const button = await toggle.elementHandle();
  try {
    await button.click();
    try {
      return await read();
    } finally {
      await button.click();
    }
  } finally {
    await button.dispose();
  }
}

/** The XPath test that an element has the class `name`. */
const hasClass = (name) => `contains(concat(' ', @class, ' '), ' ${name} ')`;

/**
 * The value of a concealed read-only field, such as a restored phrase or a made password, as the
 * Show button of the row of actions that follows it reveals it.
 */
export function shownField(field) {
  const toggle = field
    .locator(
      `xpath=following-sibling::*[${hasClass("recovered-secret-actions")} or ${hasClass("share-secret-actions")}][1]`,
    )
    .locator(".secret-toggle");
  return shownSecret(toggle, () => field.evaluate((field) => field.value));
}
