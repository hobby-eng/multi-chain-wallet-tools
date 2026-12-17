// The "?" marks that several tabs of the MnemoCode panel share, written once: the template names
// each by a comment `<!-- MNEMOCODE_HELP: <mark> [<tab>] -->`, which the build replaces with the
// mark (help-markup.mjs). `<tab>` is the prefix of the tab's ids, such as "decode" for
// `#mnemocode-decode-repair-note`, a paragraph of the popover that the page fills. A mark that
// explains part of MnemoCode leads its "More" link to MnemoCode's README (help-links.mjs). The
// decoy of MnemoCode's hidden QR has its mark here too, which Encode and the SeedQR tab share.
import { optionHelp } from "./help-markup.mjs";
import { SHARE_QR_TABS } from "./share-qr-form-template.mjs";

const MARKER_PATTERN = /<!--\s*MNEMOCODE_HELP\s*:\s*([a-z-]+)(?:\s+([a-z0-9-]+))?\s*-->/gu;

/** The forms every tab offers, as one sentence. */
const FORMS =
  "English words, word numbers 1 to 2048, four-digit Unicode codes, colors as Unicode text, or #RRGGBB colors.";

/** What each tab's Representation adds to the forms. */
const REPRESENTATION_ENDS = {
  encode:
    "English words and word numbers need Seedshift, since without it they are the phrase itself. Embroidery hides the phrase in the legend of a cross-stitch pattern made from your picture.",
  reencode: "A record names its own representation; this choice is for raw codes.",
  decode:
    "Auto-detect takes a record's own representation, and raw codes only where exactly one representation reads them all.",
};

/** Each mark by its name in the marker; `tab` is the prefix of the tab's ids. */
/** The tab a mark whose note the page fills must name, or a refusal: its note's id needs it. */
function tabbed(tab, mark) {
  if (tab === undefined) throw new Error(`The MnemoCode help mark ${mark} needs a tab.`);
  return tab;
}

/** What the decoy's Generate fills in, as the "?" beside it says. */
const DECOY_SAMPLES = [
  "Generate fills every field of the chosen kind with invented values, a new set on each click. Websites and email addresses end in .example, a name reserved for examples that no one can register, and phone numbers come from ranges that the UK regulator Ofcom keeps for TV and radio drama.",
  "The lists behind these values ship with this open-source tool, and anyone who knows the .example ending or the drama ranges can tell that such an address or number is invented. Change at least one field to make the decoy harder to recognise.",
];

/** The "?" of the decoy's Generate on each tab, whose "More" leads to that tab's decoy section. */
const DECOY_SAMPLE_MARKS = {
  seedqr: () =>
    optionHelp("deriver-seedqr-decoy", "What Generate fills in", "Generate", DECOY_SAMPLES),
  encode: () =>
    optionHelp("deriver-mnemocode-encode-qr", "What Generate fills in", "Generate", DECOY_SAMPLES),
  ...Object.fromEntries(
    SHARE_QR_TABS.map((tab) => [
      tab,
      () => optionHelp(`deriver-${tab}-decoy`, "What Generate fills in", "Generate", DECOY_SAMPLES),
    ]),
  ),
};

const MARKS = {
  mode: () =>
    optionHelp(
      "deriver-mnemocode-mode",
      "What the transformation modes do",
      "Transformation mode",
      [
        "Direct writes the phrase itself in another form, which anyone who knows the form reads back. MnemoCode Seedshift and the Original Seedshift shift every word by dates you choose: the result is a valid BIP39 phrase of another wallet until the same dates decode it.",
        "MnemoCode Seedshift recalculates the checksum, so the dates alone decode it. The Original Seedshift shifts whole words as the original Seedshift program did, for backups made with it: MnemoCode gives the result a checksum-valid last word and shows the original one, which you keep, since without it decoding can give two phrases.",
        "Wrong dates give no error, only another valid phrase, so keep the dates exactly.",
      ],
      "mnemocode:transformation-modes",
    ),
  representation: (tab) => {
    const end = REPRESENTATION_ENDS[tab];
    if (end === undefined) throw new Error(`No Representation help for the tab ${tab}.`);
    return optionHelp(
      "deriver-mnemocode-representation",
      "What the representations are",
      "Representation",
      [`How the codes are written: ${FORMS} ${end}`],
      "mnemocode:backup-formats",
    );
  },
  "repair-words": (tab) =>
    optionHelp(
      "deriver-mnemocode-repair-select",
      "What repair words are",
      "Repair words",
      // The page fills it with MnemoCode's words: what repair words do, or why a mode or form
      // takes none (RepairWordsChoice).
      [{ id: `mnemocode-${tabbed(tab, "repair-words")}-repair-note`, text: "" }],
      "mnemocode:repair-words",
    ),
  "last-word": (tab) =>
    optionHelp(
      "deriver-mnemocode-last-word",
      "What the last word is",
      "The word to remember",
      // MnemoCode's words of the question, which the page fills (LastWordField).
      [{ id: `mnemocode-${tabbed(tab, "last-word")}-last-word-note`, text: "" }],
      "mnemocode:transformation-modes",
    ),
  "word-count": () =>
    optionHelp(
      "deriver-mnemocode-word-count",
      "Why the word count is asked",
      "Words of the seed phrase",
      [
        "Printed cards end with decoy codes that belong to nothing: the word count leaves them out. A record, and the codes of a QR code or of a file other than cards, are read whole.",
      ],
    ),
  files: (tab) =>
    optionHelp(
      "deriver-mnemocode-files",
      "Which files are read",
      "Backups from files or a folder",
      // The files a pick reads and MnemoCode's bounds, which the page fills (BackupFilePick).
      [{ id: `mnemocode-${tabbed(tab, "files")}-files-note`, text: "" }],
      "mnemocode:3-decode",
    ),
  "list-passphrase": () =>
    optionHelp(
      "deriver-mnemocode-candidate-list",
      "How the passphrase protects the list",
      "List passphrase",
      [
        "The list is encrypted with scrypt at work factor 2^18: about 256 MiB of memory and a few seconds in this page. The Discovery Scanner asks for the same passphrase to open it.",
      ],
      "mnemocode:candidate-lists-for-discovery",
    ),
  "search-limits": () =>
    optionHelp(
      "deriver-mnemocode-search-settings",
      "What the search limits do",
      "Search limits",
      SEARCH_LIMITS,
    ),
  "plain-list": () =>
    optionHelp(
      "deriver-mnemocode-candidate-list",
      "What an unencrypted list holds",
      "A list without encryption",
      [
        "It holds real seed phrases and, when the recovery is right, your wallet's own, with the BIP39 passphrase if one was given. Save it only on this offline computer and delete it after use.",
      ],
      "mnemocode:candidate-lists-for-discovery",
    ),
  "decoy-samples": (tab) => {
    const name = tabbed(tab, "decoy-samples");
    if (!Object.hasOwn(DECOY_SAMPLE_MARKS, name))
      throw new Error(`No decoy Generate help for the tab ${name}.`);
    return DECOY_SAMPLE_MARKS[name]();
  },
};

/** What the search limits' fields do, which their "?" says for every search. */
const SEARCH_LIMITS = [
  "Leave a field blank for MnemoCode's own question, which a search asks first where it would take longer than twelve hours on this computer. A smaller allowance of combinations asks for confirmation; the search still covers every combination.",
  "For a date search, progress is reported every few thousand combinations unless you set another count, and Candidates shown changes only what is displayed: the wallet comparison and a candidate file still cover the whole search.",
];

/** The build's expansion of the MnemoCode panel's shared "?" marks. */
export class MnemoCodeHelpTemplate {
  /** The mark `name` of the tab `tab`; refuses a name it does not know. */
  render(name, tab) {
    if (!Object.hasOwn(MARKS, name)) throw new Error(`No MnemoCode help mark ${name}.`);
    return MARKS[name](tab);
  }

  /** Replaces every `<!-- MNEMOCODE_HELP: … -->` of `template` with its mark. */
  expand(template) {
    return template.replace(MARKER_PATTERN, (_marker, name, tab) => this.render(name, tab));
  }
}
