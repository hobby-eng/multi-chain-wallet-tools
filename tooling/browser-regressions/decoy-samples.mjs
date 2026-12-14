import assert from "node:assert/strict";
import {
  EMAILS,
  NOTES,
  PERSON_NAMES,
  SECTORS,
} from "../../packages/recovery-backup/src/decoy-sample-data.ts";

// The decoy's Generate as a page shows it, for the SeedQR tab's hidden form and MnemoCode Encode's
// decoy QR: a click fills every field of the chosen kind, the values come from the sample lists or
// their safe ranges, and the visible text a QR is made of is written here by hand from each
// format's rules (vCard 3.0, ZXing's WIFI:, RFC 6068, RFC 3966, RFC 5870).

/** A London or mobile number of Ofcom's drama ranges, in international form. */
const DRAMA_NUMBER = /^\+44 (?:20 7946 0\d{3}|7700 900\d{3})$/u;
/** An invented domain: a company label of letters and digits, then .example. */
const INVENTED_DOMAIN = /^[a-z0-9]{1,18}\.example$/u;
/** Ten-thousandths of a degree, as a sample writes a coordinate. */
const DEGREES = /^-?\d{1,3}\.\d{4}$/u;
/** A Wi-Fi value that reads as hexadecimal, which ZXing's WIFI: text quotes. */
const HEXADECIMAL = /^[0-9A-Fa-f]+$/u;
/** The scheme of a website the page writes. */
const HTTPS = "https://";

/** Whether `values` are plausible samples of `kind`; fails with the kind's name where not. */
function assertPlausible(kind, values) {
  const employers = SECTORS.flatMap(({ employers: names }) => names);
  const checks = {
    contact: () => {
      assert.ok(PERSON_NAMES.includes(values.name), values.name);
      assert.ok(employers.includes(values.organisation), values.organisation);
      assert.match(values.website, INVENTED_DOMAIN);
      assert.equal(values.email, `contact@${values.website}`);
      assert.match(values.phone, DRAMA_NUMBER);
    },
    website: () => {
      const [domain, ...path] = values.address.split("/");
      assert.match(domain, INVENTED_DOMAIN);
      assert.ok(
        SECTORS.some(({ pages }) => pages.includes(`/${path.join("/")}`)),
        values.address,
      );
    },
    text: () => assert.ok(NOTES.includes(values.text), values.text),
    wifi: () => {
      assert.ok(["WPA", "nopass"].includes(values.security), values.security);
      assert.notEqual(values.ssid, "");
      assert.equal(values.password === "", values.security === "nopass");
    },
    email: () => {
      const [mailbox, domain] = values.address.split("@");
      assert.match(domain, INVENTED_DOMAIN);
      assert.ok(
        EMAILS.some(
          (email) =>
            email.mailbox === mailbox &&
            email.subject === values.subject &&
            email.message === values.body,
        ),
        values.subject,
      );
    },
    phone: () => assert.match(values.number, DRAMA_NUMBER),
    location: () => {
      assert.match(values.latitude, DEGREES);
      assert.match(values.longitude, DEGREES);
    },
  };
  checks[kind]();
}

/** A Wi-Fi value as ZXing's WIFI: text writes it; the samples hold no character it escapes. */
const wifiValue = (value) => (HEXADECIMAL.test(value) ? `"${value}"` : value);

/** The visible text of a decoy of `kind` with `values`, written from its format's rules. */
export function decoyText(kind, values) {
  const texts = {
    // The samples hold none of the characters that a vCard text value escapes.
    contact: () =>
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:;${values.name};;;`,
        `FN:${values.name}`,
        `ORG:${values.organisation}`,
        `TITLE:${values.title}`,
        `TEL:${values.phone}`,
        `EMAIL:${values.email}`,
        `URL:${HTTPS}${values.website}/`,
        "END:VCARD",
      ].join("\r\n"),
    website: () => `${HTTPS}${values.address}`,
    text: () => values.text,
    wifi: () =>
      values.security === "nopass"
        ? `WIFI:T:nopass;S:${wifiValue(values.ssid)};;`
        : `WIFI:T:${values.security};S:${wifiValue(values.ssid)};P:${wifiValue(values.password)};;`,
    email: () =>
      `mailto:${values.address}?subject=${encodeURIComponent(values.subject)}` +
      `&body=${encodeURIComponent(values.body)}`,
    phone: () => `tel:${values.number.replaceAll(" ", "")}`,
    location: () => `geo:${values.latitude},${values.longitude}`,
  };
  return texts[kind]();
}

/**
 * The decoy of the fields named `#{prefix}-decoy-…`: its kind's values as the page shows them, and
 * its Generate.
 */
export class DecoyForm {
  #page;
  #prefix;

  constructor(page, prefix) {
    this.#page = page;
    this.#prefix = prefix;
  }

  /** The chosen kind's values, by field name. */
  async values(kind) {
    const start = `${this.#prefix}-decoy-${kind}-`;
    return this.#page
      .locator(`#${this.#prefix}-decoy-fields [id^="${start}"]`)
      .evaluateAll(
        (controls, from) =>
          Object.fromEntries(controls.map((control) => [control.id.slice(from), control.value])),
        start.length,
      );
  }

  /**
   * Chooses `kind`, clicks Generate twice and returns the second set: each set fills every field
   * plausibly, and the second differs from the first.
   */
  async generate(kind) {
    await this.#page.locator(`#${this.#prefix}-decoy-kind`).selectOption(kind);
    const generate = this.#page.locator(`#${this.#prefix}-decoy-generate`);
    await generate.click();
    const first = await this.values(kind);
    assertPlausible(kind, first);
    await generate.click();
    const second = await this.values(kind);
    assertPlausible(kind, second);
    assert.notDeepEqual(second, first, `${kind}: Generate gave the same values twice`);
    return second;
  }

  /** The "?" beside Generate: invented values, and a "More" link to `section` of docs/HELP.md. */
  async assertHelp(section) {
    const mark = this.#page.locator(`#${this.#prefix}-decoy .option-help`);
    assert.match(
      (await mark.locator(".recovery-help-popover").textContent()) ?? "",
      /invented values[\s\S]*\.example[\s\S]*Ofcom[\s\S]*Change at least one field/u,
    );
    assert.match(
      (await mark.locator(".help-more a").getAttribute("href")) ?? "",
      new RegExp(`/docs/HELP\\.md#${section}$`, "u"),
    );
  }
}
