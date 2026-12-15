// The release facts of a tool's passport, written the same way in every tool: version, release
// date, edition and profile, the lists a tool adds (its coins, its features), the source/build
// fingerprint, the checksum file and the build line of the footer. Each cell's id is the tool's
// prefix and the cell's name: #psbt-build-version, #viewer-build-version, #build-version.
import { buildFooterText } from "./build-footer.js";
import { requireQueryElement } from "./dom.js";

/** The build facts a passport shows, as BUILD_INFO holds them. */
export interface ReleaseFacts {
  readonly version: string;
  readonly releaseDate: string;
  readonly edition: string;
  readonly profile: string;
  readonly fingerprint: string;
  readonly checksumFile: string;
}

/** The lists a tool's passport adds to the release facts, each in a cell of its own. */
export interface ReleaseLists {
  /** The coins the build includes, written into `<prefix>build-coins`. */
  readonly coins?: string;
  /** The features the build includes, written into `<prefix>build-features`. */
  readonly features?: string;
}

/** A tool's release passport and the build line of its footer. */
export class ReleasePassport {
  readonly #document: Document;
  readonly #prefix: string;

  /** The passport of `document` whose cells' ids start with `prefix` ("" for none). */
  constructor(document: Document, prefix: string) {
    this.#document = document;
    this.#prefix = prefix;
  }

  /**
   * Writes `facts` and `lists` into their cells and the footer's build line. Every cell must be in
   * the page: a passport that lacks one is a broken template, not a shorter passport.
   */
  populate(facts: ReleaseFacts, lists: ReleaseLists = {}): void {
    this.#write("build-version", facts.version);
    this.#write("build-date", facts.releaseDate);
    this.#write("build-edition", facts.edition);
    this.#write("build-profile", facts.profile);
    if (lists.coins !== undefined) this.#write("build-coins", lists.coins);
    if (lists.features !== undefined) this.#write("build-features", lists.features);
    this.#write("build-fingerprint", facts.fingerprint);
    this.#write("artifact-checksum-file", facts.checksumFile);
    this.#write("build-footer", buildFooterText(facts));
  }

  #write(cell: string, text: string): void {
    requireQueryElement<HTMLElement>(
      this.#document,
      `#${this.#prefix}${cell}`,
      "Release passport",
    ).textContent = text;
  }
}
