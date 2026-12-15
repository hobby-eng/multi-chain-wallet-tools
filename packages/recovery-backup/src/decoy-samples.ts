// Generate's invented values for a decoy: for each kind of DECOY_KINDS (decoy-qr-text.ts), every
// field filled with a plausible sample, drawn without bias (UniformDraw) from the fixed lists of
// decoy-sample-data.ts. A contact is made as MnemoCode makes the person on its business cards
// (crates/mnemocode-cards/src/details.rs, card_identity): a sector, one of its employers, a role
// that the sector or any employer gives, a whole name, and the company's invented domain for the
// email and the website. Websites and email addresses end in .example and phone numbers come from
// Ofcom's drama ranges, so that no address or number reaches a real company or person. Every value
// is one line of printable text, which the kind's own checks accept. The samples are not secret.
// Decided: no startup known answer, since a sample holds no secret and the kind's checks refuse a
// malformed one when its QR is made; the unit tests hold the known answers.
import type { RandomBytes } from "@ckd/core/random-byte-source.js";
import { secureRandomBytes } from "@ckd/core/secure-random.js";
import { UniformDraw } from "@ckd/core/uniform-draw.js";
import type { DecoyKindId, DecoyValues } from "./decoy-qr-text.js";
import {
  LANDMARKS,
  COMMON_ROLES,
  CONTACT_MAILBOX,
  DEGREE_DECIMALS,
  DRAMA_RANGES,
  EMAILS,
  HEX_DIGITS,
  HOME_NETWORKS,
  INVENTED_DOMAIN_ENDING,
  LONGEST_DOMAIN_LABEL,
  NOTES,
  OPEN_NETWORKS,
  PERSON_NAMES,
  ROUTER_BANDS,
  ROUTER_NAMES,
  ROUTER_SUFFIX_DIGITS,
  SECTORS,
  STICKER_CHARACTERS,
  STICKER_DIGITS,
  STICKER_LENGTH,
  WIFI_SECURITIES,
  type SampleSector,
  type SampledSecurity,
} from "./decoy-sample-data.js";

/**
 * Samples drawn before one equal to the values shown is kept anyway. The likeliest sample, a note
 * at 1 in 20, repeats the one shown 8 times in a row about once in 2.6 · 10^10.
 */
const MOST_SAMPLE_DRAWS = 8;
/** The decimal digits. */
const DIGITS = "0123456789";

/** How a kind's sample is drawn. */
type Sampler = (draw: UniformDraw) => DecoyValues;

/** `count` characters drawn from `alphabet`. */
function characters(draw: UniformDraw, alphabet: string, count: number): string {
  const choices = Array.from(alphabet);
  return Array.from({ length: count }, () => draw.pick(choices)).join("");
}

/** Letters and digits of one word, as they can stand in a domain name (MnemoCode domain_letters). */
function domainLetters(word: string): string {
  return word
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/gu, "");
}

/**
 * The invented domain of `company`, as MnemoCode's contact_domain makes it: a long name keeps its
 * first words only, the way companies shorten their domains. A change there goes here too.
 */
function inventedDomain(company: string): string {
  const words = company
    .split(/\s+/u)
    .filter((part) => part !== "")
    .map(domainLetters);
  let label = "";
  for (const word of words) {
    if (label !== "" && label.length + word.length > LONGEST_DOMAIN_LABEL) break;
    label += word;
  }
  return `${label.slice(0, LONGEST_DOMAIN_LABEL) || "company"}${INVENTED_DOMAIN_ENDING}`;
}

/** An employer, its sector and its invented domain. */
function employer(draw: UniformDraw): {
  readonly sector: SampleSector;
  readonly company: string;
  readonly domain: string;
} {
  const sector = draw.pick(SECTORS);
  const company = draw.pick(sector.employers);
  return { sector, company, domain: inventedDomain(company) };
}

/** A number of one of Ofcom's drama ranges. */
function dramaNumber(draw: UniformDraw): string {
  const { prefix, digits } = draw.pick(DRAMA_RANGES);
  return `${prefix}${characters(draw, DIGITS, digits)}`;
}

/** A network name with a password: a home's own name, or a router's default. */
function securedNetwork(draw: UniformDraw): string {
  if (draw.below(2) === 0) return draw.pick(HOME_NETWORKS);
  const band = draw.pick(ROUTER_BANDS);
  return `${draw.pick(ROUTER_NAMES)}${band}-${characters(draw, HEX_DIGITS, ROUTER_SUFFIX_DIGITS)}`;
}

/** A password as a router's sticker prints it: letters and digits, or digits only. */
function stickerPassword(draw: UniformDraw): string {
  return draw.below(2) === 0
    ? characters(draw, STICKER_CHARACTERS, STICKER_LENGTH)
    : characters(draw, DIGITS, STICKER_DIGITS);
}

/** The network name and password of each security that a sample takes. */
const NETWORKS: { readonly [Security in SampledSecurity]: Sampler } = {
  WPA: (draw) => ({ ssid: securedNetwork(draw), password: stickerPassword(draw) }),
  nopass: (draw) => ({ ssid: draw.pick(OPEN_NETWORKS), password: "" }),
};

/** A number of ten-thousandths of a degree as RFC 5870 writes decimal degrees. */
function degrees(units: number): string {
  const scale = 10 ** DEGREE_DECIMALS;
  const magnitude = Math.abs(units);
  const fraction = String(magnitude % scale).padStart(DEGREE_DECIMALS, "0");
  return `${units < 0 ? "-" : ""}${Math.trunc(magnitude / scale)}.${fraction}`;
}

/** Each kind's sample, by the names of its fields. */
const SAMPLERS: { readonly [Kind in DecoyKindId]: Sampler } = {
  contact: (draw) => {
    const { sector, company, domain } = employer(draw);
    return {
      name: draw.pick(PERSON_NAMES),
      organisation: company,
      title: draw.pick([...sector.roles, ...COMMON_ROLES]),
      phone: dramaNumber(draw),
      email: `${CONTACT_MAILBOX}@${domain}`,
      website: domain,
    };
  },
  website: (draw) => {
    const { sector, domain } = employer(draw);
    return { address: `${domain}${draw.pick(sector.pages)}` };
  },
  text: (draw) => ({ text: draw.pick(NOTES) }),
  wifi: (draw) => {
    const security = draw.pick(WIFI_SECURITIES);
    return { security, ...NETWORKS[security](draw) };
  },
  email: (draw) => {
    const { mailbox, subject, message } = draw.pick(EMAILS);
    return { address: `${mailbox}@${employer(draw).domain}`, subject, body: message };
  },
  phone: (draw) => ({ number: dramaNumber(draw) }),
  location: (draw) => {
    const landmark = draw.pick(LANDMARKS);
    return { latitude: degrees(landmark.latitude), longitude: degrees(landmark.longitude) };
  },
};

/** Whether `sample` holds the values `shown`, field by field; a field not shown is empty. */
export function sameValues(sample: DecoyValues, shown: DecoyValues): boolean {
  return Object.entries(sample).every(([name, value]) => value === (shown[name] ?? ""));
}

/**
 * Invented values for every field of the decoy kind `kind`, by field name: a new set, drawn as any
 * sample is, but never the values `shown` unless eight draws in a row give them. `randomBytes` is
 * only for a test's deterministic source; a page always uses the browser's cryptographic
 * generator. Refuses a source that gives no usable number (core.uniform-draw.random).
 */
export function decoySample(
  kind: DecoyKindId,
  shown: DecoyValues,
  randomBytes: RandomBytes = secureRandomBytes,
): DecoyValues {
  const draw = new UniformDraw(randomBytes);
  const sampler = SAMPLERS[kind];
  let sample = sampler(draw);
  for (let drawn = 1; drawn < MOST_SAMPLE_DRAWS && sameValues(sample, shown); drawn += 1)
    sample = sampler(draw);
  return sample;
}

/** The draws of one more share's decoy before a text already given is kept. */
const MOST_SHARE_DRAWS = 1000;

/**
 * `first` and `count - 1` more samples of `kind` for the shares of one backup, each a text that
 * `text` writes and none given before while the kind has others: a kind with few values, such as
 * Location's landmarks, repeats one only when the shares outnumber them. `randomBytes` as for
 * decoySample.
 */
export function shareDecoyTexts(
  kind: DecoyKindId,
  first: DecoyValues,
  count: number,
  text: (values: DecoyValues) => string,
  randomBytes: RandomBytes = secureRandomBytes,
): string[] {
  const texts = [text(first)];
  let shown = first;
  while (texts.length < count) {
    let next = "";
    for (let draw = 0; draw < MOST_SHARE_DRAWS && (draw === 0 || texts.includes(next)); draw += 1) {
      shown = decoySample(kind, shown, randomBytes);
      next = text(shown);
    }
    texts.push(next);
  }
  return texts;
}
