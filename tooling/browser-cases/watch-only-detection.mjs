import assert from "node:assert/strict";

// BIP86's published test vector: the root and account 0 extended public keys of the
// "abandon … about" phrase, which the Deriver shows as Master xpub and Account xpub.
const ROOT_XPUB =
  "xpub661MyMwAqRbcFkPHucMnrGNzDwb6teAX1RbKQmqtEF8kK3Z7LZ59qafCjB9eCRLiTVG3uxBxgKvRgbubRhqSKXnGGb1aoaqLrpMBDrVxga8";
const ACCOUNT_XPUB =
  "xpub6BgBgsespWvERF3LHQu6CnqdvfEvtMcQjYrcRzx53QJjSxarj2afYWcLteoGVky7D3UKDP9QyrLprQ3VCECoY49yfdDEHGCtMMj92pReUsQ";

/**
 * The detection under the public keys reads them with the edition's profile, as the scan does: a
 * Bitcoin account xpub of the Multi-Chain Edition is recognized there, and a root xpub is refused
 * with its own reason. No request is made.
 */
export class WatchOnlyDetectionCase {
  static async run(page) {
    const frame = page.frames().find((candidate) => candidate.parentFrame() === page.mainFrame());
    assert.ok(frame, "The opaque input frame must exist");
    await frame.locator("#public-source-tab").click();
    await frame.locator("#recovery-coin").selectOption("bitcoin");
    const detection = frame.locator("#watch-only-detection");
    const detected = async (key, expected) => {
      await frame.locator("#watch-only-keys").fill(key);
      await frame.waitForFunction(
        ([text]) => document.getElementById("watch-only-detection").textContent.includes(text),
        [expected],
      );
      return (await detection.textContent()) ?? "";
    };
    const account = await detected(ACCOUNT_XPUB, "Only the public-key tab is scanned.");
    assert.doesNotMatch(account, /No supported scan/u);
    await detected(ROOT_XPUB, "A root/master xpub cannot derive standard wallet accounts.");
    return "The Scanner's detection recognizes a Bitcoin account xpub (BIP86 vector) as its scan does, and refuses a root xpub with its reason";
  }
}
