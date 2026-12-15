// The invented values that a decoy's Generate draws from (decoy-samples.ts), kept apart from the
// code that draws them. Every list is fixed and ships with the page, so a decoy left exactly as
// drawn can be matched against this file; the page's "?" asks for at least one field changed.
//
// Copied from MnemoCode 0.3.0 (commit adab897), crates/mnemocode-cards/src/details.rs, whose
// WebAssembly does not export them: PERSON_NAMES, the employers and roles of each sector
// (CompanySector) and COMMON_ROLES, and the rules of an invented contact (INVENTED_DOMAIN_ENDING,
// LONGEST_DOMAIN_LABEL, and its phone number from Ofcom's London drama range). A change there goes
// here too. Added here: the pages of each sector's websites, the notes, the Wi-Fi networks, the
// emails, Ofcom's mobile drama range and the cities.
import type { WifiSecurity } from "./decoy-qr-text.js";

/**
 * Whole names stay together, with no random mix of first names and surnames from different
 * cultures (MnemoCode PERSON_NAMES).
 */
export const PERSON_NAMES = [
  "Alex Morgan",
  "James Carter",
  "Daniel Brooks",
  "Oliver Reed",
  "Henry Bennett",
  "Thomas Hayes",
  "William Foster",
  "Ethan Clarke",
  "Liam Parker",
  "Samuel Ellis",
  "Emma Collins",
  "Olivia Bennett",
  "Charlotte Reed",
  "Amelia Brooks",
  "Sophia Turner",
  "Grace Morgan",
  "Hannah Clarke",
  "Emily Hayes",
  "Alice Foster",
  "Lucy Parker",
  "Lukas Weber",
  "Anna Fischer",
  "Jonas Bauer",
  "Clara Hoffmann",
  "Julien Moreau",
  "Camille Laurent",
  "Nicolas Martin",
  "Lea Dubois",
  "Matteo Rossi",
  "Giulia Conti",
  "Luca Ferraro",
  "Sofia Ricci",
  "Javier Navarro",
  "Lucia Romero",
  "Ines Costa",
  "Tiago Almeida",
  "Pieter de Vries",
  "Eva van Dijk",
  "Lars Nyberg",
  "Ingrid Berg",
  "Mikkel Larsen",
  "Aino Koskinen",
  "Jakub Nowak",
  "Zofia Kowalska",
  "Tomas Novak",
  "Petra Svobodova",
  "Andrei Popescu",
  "Elena Ionescu",
  "Nikos Papadakis",
  "Eleni Nikolaou",
  "Emre Yilmaz",
  "Selin Kaya",
  "Hana Tanaka",
  "Kenji Mori",
  "Arjun Mehta",
  "Priya Shah",
  "Minjun Kim",
  "Leila Mansour",
  "Omar Haddad",
  "Amina Diallo",
] as const;

/** A sector of the invented employers. */
export interface SampleSector {
  /** Its employers (MnemoCode CompanySector::employers). */
  readonly employers: readonly string[];
  /** The roles that only an employer of the sector gives (MnemoCode CompanySector::roles). */
  readonly roles: readonly string[];
  /** Pages of an employer's website, as a path; added here. */
  readonly pages: readonly string[];
}

/** The sectors, in MnemoCode's order: software, architecture, property and consulting. */
export const SECTORS: readonly SampleSector[] = [
  {
    employers: [
      "Norvale Systems",
      "Elmbridge Digital",
      "Rillford Technologies",
      "Ashmere Software",
      "Fenwick Networks",
    ],
    roles: [
      "Software Engineer",
      "Solutions Architect",
      "IT Consultant",
      "Technical Director",
      "DevOps Engineer",
      "Senior DevOps Engineer",
    ],
    pages: ["/support", "/careers", "/docs/getting-started", "/blog/release-notes", "/contact"],
  },
  {
    employers: [
      "Alderwick Architecture",
      "Larchfield Interiors",
      "Merewood Design",
      "Pennfold Spaces",
      "Ashcombe Atelier",
    ],
    roles: ["Architect", "Interior Designer", "Architectural Designer", "Design Director"],
    pages: ["/projects", "/projects/residential", "/studio", "/journal", "/contact"],
  },
  {
    employers: [
      "Bellmere Property",
      "Oakstead Homes",
      "Wrenford Estates",
      "Alderbridge Realty",
      "Merrow Property",
    ],
    roles: ["Property Consultant", "Real Estate Advisor", "Property Manager"],
    pages: ["/listings", "/lettings", "/new-homes", "/valuation", "/contact"],
  },
  {
    employers: [
      "Halden Advisory",
      "Norwick Consulting",
      "Fieldmere Partners",
      "Ashford Operations",
      "Elmward Business Services",
    ],
    roles: ["Strategy Consultant", "Management Consultant", "Operations Consultant"],
    pages: ["/insights", "/services/strategy", "/case-studies", "/team", "/contact"],
  },
];

/** The roles that an employer of any sector may give (MnemoCode COMMON_ROLES). */
export const COMMON_ROLES = [
  "Sales Manager",
  "Sales Consultant",
  "Account Manager",
  "Client Advisor",
  "Business Consultant",
  "Business Development Manager",
  "Business Analyst",
  "Senior Business Analyst",
  "Operations Manager",
  "Project Manager",
] as const;

/**
 * Invented websites and email addresses end in .example, reserved for examples (RFC 2606), so that
 * an invented address can never be the mailbox or website of a real company.
 */
export const INVENTED_DOMAIN_ENDING = ".example";
/** The longest company part of an invented address, as MnemoCode keeps it to fit its cards. */
export const LONGEST_DOMAIN_LABEL = 18;
/** The mailbox of a contact's email at its company's domain, as MnemoCode writes it. */
export const CONTACT_MAILBOX = "contact";

/**
 * A range of UK numbers that Ofcom keeps for TV and radio drama and does not allocate to phone
 * companies, so that a number drawn rings no one: `prefix` followed by `digits` digits.
 */
export interface DramaRange {
  readonly prefix: string;
  readonly digits: number;
}

/**
 * Ofcom's drama ranges for London, 020 7946 0000 to 0999 (MnemoCode's +44 20 7946 0281 is one),
 * and for mobiles, 07700 900000 to 900999, in international form.
 */
export const DRAMA_RANGES: readonly DramaRange[] = [
  { prefix: "+44 20 7946 0", digits: 3 },
  { prefix: "+44 7700 900", digits: 3 },
];

/** Short everyday notes, for a plain text decoy. */
export const NOTES = [
  "Pick up keys at reception, 9:30",
  "Dentist on Thursday at 4:15",
  "Call the plumber about the kitchen tap",
  "Bins go out on Tuesday night",
  "Parcel for flat 3 is at the corner shop",
  "Team lunch moved to Friday, 12:30",
  "Buy milk, eggs and bread",
  "Water the plants while we're away",
  "Bring the blue folder to the meeting",
  "Return the library books by the 14th",
  "Spare charger is in the top drawer",
  "School pick-up at 3:15 today",
  "Meeting room 2B is booked until 11:00",
  "Order more printer paper",
  "Feed the cat at 7 am and 6 pm",
  "Train leaves at 17:42 from platform 4",
  "Car service on Monday at 8:00",
  "Hall light needs a new bulb",
  "Recycling goes out every other Wednesday",
  "Book a table for four on Saturday",
] as const;

/** Names that people give their home networks, for a network with a password. */
export const HOME_NETWORKS = [
  "Kitchen WiFi",
  "Garden Office",
  "Upstairs 5G",
  "Flat 4B",
  "The Burrow",
  "Maple House",
  "Rose Cottage",
  "Hillside Home",
  "Loft Network",
  "Number 12",
] as const;

/**
 * The first part of a router's default network name, which a router follows with a hyphen, at
 * times its band, and the last four hexadecimal digits of its hardware address.
 */
export const ROUTER_NAMES = ["WiFi", "Home", "Fibre", "Router", "HomeHub"] as const;
/** The band a default network name may add after its first part; empty where it adds none. */
export const ROUTER_BANDS = ["", "-5G", "-2.4G"] as const;
/** Hexadecimal digits in upper case, as routers print them. */
export const HEX_DIGITS = "0123456789ABCDEF";
/** The hexadecimal digits that end a default network name. */
export const ROUTER_SUFFIX_DIGITS = 4;

/** A Wi-Fi security that a sample takes: WEP, which phones warn about or refuse, stands out. */
export type SampledSecurity = Exclude<WifiSecurity, "WEP">;
/** The securities a sample takes, each as often as it stands here: mostly WPA, at times none. */
export const WIFI_SECURITIES: readonly SampledSecurity[] = ["WPA", "WPA", "WPA", "nopass"];

/** Names of public networks, which are open, without a password. */
export const OPEN_NETWORKS = [
  "Library Guest",
  "Station Cafe Free WiFi",
  "Harbour Hotel Guest",
  "Riverside Market WiFi",
  "Town Hall Public",
  "Bus Station Free WiFi",
] as const;

/**
 * The characters of a password printed on a router's sticker: upper-case letters and digits
 * without 0, O, 1 and I, which read alike on a small label. A list of its own: the look-alikes of
 * the page's random-character passwords (character-password-values.ts) come with MHFE only.
 */
export const STICKER_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** The length of a sticker password of those characters. */
export const STICKER_LENGTH = 12;
/** The length of a sticker password of digits only, as some routers print it. */
export const STICKER_DIGITS = 8;

/** An email to a company's shared mailbox: the mailbox, the subject and a one-line message. */
export interface SampleEmail {
  readonly mailbox: string;
  readonly subject: string;
  readonly message: string;
}

/** Everyday emails to a company. */
export const EMAILS: readonly SampleEmail[] = [
  {
    mailbox: "accounts",
    subject: "Invoice for March",
    message: "Please find the March invoice attached. Let me know if anything needs changing.",
  },
  {
    mailbox: "bookings",
    subject: "Meeting room on Thursday",
    message: "Could we have the small meeting room from 10:00 to 11:30 on Thursday?",
  },
  {
    mailbox: "info",
    subject: "Opening hours over the holidays",
    message: "Will the office be open between Christmas and New Year?",
  },
  {
    mailbox: "contact",
    subject: "Request for a quote",
    message: "Could you send a quote for the work we discussed on the phone?",
  },
  {
    mailbox: "office",
    subject: "Parking for visitors",
    message: "Is there visitor parking near the main entrance?",
  },
  {
    mailbox: "events",
    subject: "Two places for the open day",
    message: "Please reserve two places for the open day on the 18th.",
  },
  {
    mailbox: "hello",
    subject: "Thank you for today",
    message: "Thanks for your time this morning. I will send the notes by Friday.",
  },
  {
    mailbox: "support",
    subject: "Printer on the second floor",
    message: "The printer on the second floor shows a paper jam again.",
  },
];

/** A well-known landmark: its coordinates in ten-thousandths of a degree, north and east positive. */
export interface SampleLandmark {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
}

/** Decimals of a drawn latitude or longitude: ten-thousandths, about ten metres. */
export const DEGREE_DECIMALS = 4;

/**
 * Well-known landmarks on land, by the primary coordinates of their English Wikipedia articles
 * (retrieved on 2026-12-15), rounded to ten-thousandths of a degree: a location decoy is a place
 * many people photograph, never a point in a river or the sea.
 */
export const LANDMARKS: readonly SampleLandmark[] = [
  { name: "Acropolis of Athens", latitude: 379717, longitude: 237261 },
  { name: "Angkor Wat", latitude: 134125, longitude: 1038667 },
  { name: "Big Ben", latitude: 515007, longitude: -1245 },
  { name: "Brandenburg Gate", latitude: 525163, longitude: 133777 },
  { name: "Burj Khalifa", latitude: 251972, longitude: 552742 },
  { name: "CN Tower", latitude: 436426, longitude: -793871 },
  { name: "Chichen Itza", latitude: 206831, longitude: -885686 },
  { name: "Christ the Redeemer, Rio de Janeiro", latitude: -229519, longitude: -432106 },
  { name: "Colosseum", latitude: 418903, longitude: 124922 },
  { name: "Eiffel Tower", latitude: 488582, longitude: 22945 },
  { name: "Empire State Building", latitude: 407483, longitude: -739856 },
  { name: "Forbidden City", latitude: 399158, longitude: 1163908 },
  { name: "Great Pyramid of Giza", latitude: 299792, longitude: 311342 },
  { name: "Gyeongbokgung Palace, Seoul", latitude: 375799, longitude: 1269768 },
  { name: "Hagia Sophia", latitude: 410083, longitude: 289800 },
  { name: "Leaning Tower of Pisa", latitude: 437231, longitude: 103964 },
  { name: "Machu Picchu", latitude: -131633, longitude: -725456 },
  { name: "Marina Bay Sands", latitude: 12825, longitude: 1038600 },
  { name: "Mount Rushmore", latitude: 438789, longitude: -1034592 },
  { name: "Neuschwanstein Castle", latitude: 475575, longitude: 107494 },
  { name: "Obelisco de Buenos Aires", latitude: -346036, longitude: -583817 },
  { name: "Petronas Towers", latitude: 31578, longitude: 1017117 },
  { name: "Sagrada Família", latitude: 414037, longitude: 21743 },
  { name: "Statue of Liberty", latitude: 406892, longitude: -740444 },
  { name: "Sydney Opera House", latitude: -338568, longitude: 1512151 },
  { name: "Table Mountain, Cape Town", latitude: -339622, longitude: 184099 },
  { name: "Taj Mahal", latitude: 271750, longitude: 780419 },
  { name: "Tokyo Tower", latitude: 356586, longitude: 1397456 },
  { name: "Tower Bridge", latitude: 515056, longitude: -753 },
];
