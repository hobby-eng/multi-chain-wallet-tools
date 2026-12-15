// Generate's invented decoy values: every kind's fields filled, each set accepted by the kind's
// own checks; names, companies and roles from MnemoCode's lists, a role that suits its company;
// addresses under .example; phones in Ofcom's drama ranges; coordinates near a listed city; no
// control characters; and draws taken without bias from the injected source. The expected values
// of the known answers are written by hand from the lists, never by the sampler.
import { describe, expect, it } from "vitest";
import type { RandomBytes } from "@ckd/core/random-byte-source.js";
import {
  DECOY_KINDS,
  decoyKind,
  type DecoyKindId,
  type DecoyValues,
} from "../src/decoy-qr-text.js";
import {
  LANDMARKS,
  COMMON_ROLES,
  NOTES,
  PERSON_NAMES,
  SECTORS,
  STICKER_CHARACTERS,
} from "../src/decoy-sample-data.js";
import { decoySample, shareDecoyTexts } from "../src/decoy-samples.js";

/** Samples drawn of each kind with the browser's generator. */
const DRAWS = 400;
/** A London or mobile number of Ofcom's drama ranges, in international form. */
const DRAMA_NUMBER = /^\+44 (?:20 7946 0\d{3}|7700 900\d{3})$/u;
/** An invented domain: a company label of at most 18 letters and digits, then .example. */
const INVENTED_DOMAIN = /^[a-z0-9]{1,18}\.example$/u;
/** Ten-thousandths of a degree, as the samples write a coordinate. */
const DEGREES = /^-?\d{1,3}\.\d{4}$/u;
/** Unicode's controls (C0, DEL and C1), and its line and paragraph separators. */
const CONTROL = /[\p{Cc}\u2028\u2029]/u;

/** A source that hands out `draws` one byte each, in order. */
function bytes(...draws: number[]): RandomBytes & { readonly calls: () => number } {
  let next = 0;
  const source = (length: number): Uint8Array => {
    if (length !== 1) throw new Error(`Asked ${length} bytes; each queued draw is one.`);
    const value = draws[next];
    if (value === undefined) throw new Error("The queued draws ran out.");
    next += 1;
    return Uint8Array.of(value);
  };
  return Object.assign(source, { calls: () => next });
}

/** `DRAWS` samples of `kind`, each with nothing shown. */
function samples(kind: DecoyKindId): DecoyValues[] {
  return Array.from({ length: DRAWS }, () => decoySample(kind, {}));
}

/** The value of `name` in `values`, which every sample fills. */
function value(values: DecoyValues, name: string): string {
  const found = values[name];
  if (found === undefined) throw new Error(`The sample has no ${name}.`);
  return found;
}

describe("decoy samples", () => {
  it.each(DECOY_KINDS.map(({ id }) => id))(
    "fill every field of a %s decoy, and the kind's own checks build its text",
    (kind) => {
      const decoy = decoyKind(kind);
      for (const sample of samples(kind)) {
        expect(Object.keys(sample).sort()).toEqual(decoy.fields.map(({ name }) => name).sort());
        expect(() => decoy.text(sample)).not.toThrow();
      }
    },
  );

  it("write no control character, and no space at either end, in any value", () => {
    for (const { id } of DECOY_KINDS)
      for (const sample of samples(id))
        for (const text of Object.values(sample)) {
          expect(text).not.toMatch(CONTROL);
          expect(text?.trim()).toBe(text);
        }
  });

  it("take a contact's name, company and role from MnemoCode's lists, a role its sector gives", () => {
    for (const sample of samples("contact")) {
      expect(PERSON_NAMES).toContain(value(sample, "name"));
      const sector = SECTORS.find(({ employers }) =>
        employers.includes(value(sample, "organisation")),
      );
      expect(sector).toBeDefined();
      expect([...(sector?.roles ?? []), ...COMMON_ROLES]).toContain(value(sample, "title"));
    }
  });

  it("put every website and email address under .example", () => {
    for (const sample of samples("contact")) {
      expect(value(sample, "website")).toMatch(INVENTED_DOMAIN);
      expect(value(sample, "email")).toBe(`contact@${value(sample, "website")}`);
    }
    for (const sample of samples("website")) {
      const [domain, ...path] = value(sample, "address").split("/");
      expect(domain).toMatch(INVENTED_DOMAIN);
      expect(path.length).toBeGreaterThan(0);
    }
    for (const sample of samples("email"))
      expect(value(sample, "address").split("@")[1]).toMatch(INVENTED_DOMAIN);
  });

  it("draw phone numbers from Ofcom's London and mobile drama ranges only, both of them", () => {
    const numbers = [
      ...samples("phone").map((sample) => value(sample, "number")),
      ...samples("contact").map((sample) => value(sample, "phone")),
    ];
    for (const number of numbers) expect(number).toMatch(DRAMA_NUMBER);
    expect(numbers.some((number) => number.startsWith("+44 20 7946 0"))).toBe(true);
    expect(numbers.some((number) => number.startsWith("+44 7700 900"))).toBe(true);
  });

  it("place a location exactly on a listed landmark, within the fields' ranges", () => {
    for (const sample of samples("location")) {
      const [latitude, longitude] = [value(sample, "latitude"), value(sample, "longitude")];
      expect(latitude).toMatch(DEGREES);
      expect(longitude).toMatch(DEGREES);
      const [north, east] = [Number(latitude), Number(longitude)];
      expect(Math.abs(north)).toBeLessThanOrEqual(90);
      expect(Math.abs(east)).toBeLessThanOrEqual(180);
      const on = LANDMARKS.some(
        (landmark) =>
          Math.round(north * 10_000) === landmark.latitude &&
          Math.round(east * 10_000) === landmark.longitude,
      );
      expect(on).toBe(true);
    }
  });

  it("list landmarks by literal coordinates, among them the Eiffel Tower and the Sydney Opera House", () => {
    // From the English Wikipedia articles' primary coordinates, as the list says.
    expect(LANDMARKS).toContainEqual({ name: "Eiffel Tower", latitude: 488582, longitude: 22945 });
    expect(LANDMARKS).toContainEqual({
      name: "Sydney Opera House",
      latitude: -338568,
      longitude: 1512151,
    });
    expect(new Set(LANDMARKS.map(({ name }) => name)).size).toBe(LANDMARKS.length);
  });

  it("give a Wi-Fi network a sticker's password for WPA and none when open, and never WEP", () => {
    const seen = new Set<string>();
    for (const sample of samples("wifi")) {
      const security = value(sample, "security");
      const password = value(sample, "password");
      seen.add(security);
      if (security === "nopass") expect(password).toBe("");
      else expect(password).toMatch(new RegExp(`^(?:[${STICKER_CHARACTERS}]{12}|\\d{8})$`, "u"));
    }
    expect([...seen].sort()).toEqual(["WPA", "nopass"]);
  });

  it("give a contact of the injected draws, which name its company's domain as MnemoCode does", () => {
    // The fourth sector, its fifth employer, the first name, the sector's first role, the London
    // range and 000.
    expect(decoySample("contact", {}, bytes(3, 4, 0, 0, 0, 0, 0, 0))).toEqual({
      name: "Alex Morgan",
      organisation: "Elmward Business Services",
      title: "Strategy Consultant",
      phone: "+44 20 7946 0000",
      email: "contact@elmwardbusiness.example",
      website: "elmwardbusiness.example",
    });
    // The first sector's third employer: "technologies" would pass 18 letters, so it is left out.
    const rillford = decoySample("contact", {}, bytes(0, 2, 59, 15, 1, 9, 9, 9));
    expect(rillford).toMatchObject({
      name: "Amina Diallo",
      organisation: "Rillford Technologies",
      title: "Project Manager",
      phone: "+44 7700 900999",
      website: "rillford.example",
    });
  });

  it("draw a byte that would favour some notes again, as the injected source shows", () => {
    // 20 notes: a byte keeps 0 to 239, 12 values for each, and drops 240 to 255.
    const source = bytes(240, 255, 23);
    expect(decoySample("text", {}, source)).toEqual({ text: NOTES[3] });
    expect(source.calls()).toBe(3);
  });

  it("draw again a sample equal to the values shown, and keep it after eight equal draws", () => {
    expect(decoySample("text", { text: NOTES[0] }, bytes(0, 20, 1))).toEqual({ text: NOTES[1] });
    const same = bytes(...Array.from({ length: 8 }, () => 0));
    expect(decoySample("text", { text: NOTES[0] }, same)).toEqual({ text: NOTES[0] });
    expect(same.calls()).toBe(8);
  });

  it("give a contact other than the one shown, with the browser's generator", () => {
    const shown = decoySample("contact", {});
    expect(decoySample("contact", shown)).not.toEqual(shown);
  });
});

describe("the decoys of a backup's shares", () => {
  const where = (values: Readonly<Record<string, string | undefined>>): string =>
    `${values.latitude ?? ""},${values.longitude ?? ""}`;
  const first = decoySample("location", {});

  it("gives every share a location of its own while landmarks remain, then repeats", () => {
    const count = LANDMARKS.length;
    const texts = shareDecoyTexts("location", first, count, where);
    expect(texts[0]).toBe(where(first));
    expect(new Set(texts).size).toBe(count);
    const more = shareDecoyTexts("location", first, count + 3, where);
    expect(more).toHaveLength(count + 3);
    expect(new Set(more).size).toBe(count);
  });

  it("gives as many texts as shares, the first being the generated decoy", () => {
    const contact = decoySample("contact", {});
    const texts = shareDecoyTexts("contact", contact, 5, (values) => JSON.stringify(values));
    expect(texts).toHaveLength(5);
    expect(texts[0]).toBe(JSON.stringify(contact));
    expect(new Set(texts).size).toBe(5);
  });
});
