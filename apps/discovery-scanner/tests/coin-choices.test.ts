// The privacy warning above the candidate picker's coins: one line built from the groups that the
// build's coins have, each group's own note after the first sentence, and none without a group.
import { describe, expect, it } from "vitest";
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import { groupPrivacyWarning } from "../src/coin-choices.js";
import { ACCOUNT_COIN_RECOVERY_ADAPTERS } from "../src/coins/account-coins.js";
import { BITCOIN_COIN } from "../src/coins/bitcoin/coin.js";
import { CARDANO_COIN } from "../src/coins/cardano/coin.js";
import { DASH_COIN } from "../src/coins/dash/coin.js";
import { ETHEREUM_RECOVERY_ADAPTER } from "../src/coins/ethereum/index.js";
import { EVM_NETWORK_RECOVERY_ADAPTERS } from "../src/coins/evm-networks.js";
import { evmCoinFacts, evmNetworkPrivacy } from "../src/coins/evm/coin.js";

const FIRST =
  "Each selected network's provider sees that network's addresses and your IP address, so choose only the networks the wallet used.";

describe("the candidate picker's privacy warning", () => {
  it("names the operator of most EVM networks once, with its count, in a full build", () => {
    const coins = [
      BITCOIN_COIN,
      DASH_COIN,
      ETHEREUM_RECOVERY_ADAPTER,
      ...EVM_NETWORK_RECOVERY_ADAPTERS,
      CARDANO_COIN,
      ...ACCOUNT_COIN_RECOVERY_ADAPTERS,
    ];
    expect(groupPrivacyWarning(coins)).toBe(
      `${FIRST} PublicNode runs the endpoints of 8 of these 9 EVM networks and can link their addresses.`,
    );
  });

  it("counts only the build's own EVM networks", () => {
    const rows = [evmNetwork("ethereum"), evmNetwork("ethereum-classic")];
    const privacy = evmNetworkPrivacy(rows);
    // Ethereum Classic's endpoint has an operator of its own: no operator links the two.
    expect(groupPrivacyWarning(rows.map((row) => evmCoinFacts(row, { privacy })))).toBe(FIRST);
    const two = [evmNetwork("ethereum"), evmNetwork("base")];
    expect(
      groupPrivacyWarning(two.map((row) => evmCoinFacts(row, { privacy: evmNetworkPrivacy(two) }))),
    ).toBe(
      `${FIRST} PublicNode runs the endpoints of both EVM networks and can link their addresses.`,
    );
  });

  it("takes a group's note from whichever of its coins carries it", () => {
    const coin = (id: string, groupNote?: string) => ({
      id,
      label: id,
      group: "EVM networks",
      ...(groupNote === undefined ? {} : { groupNote }),
    });
    expect(groupPrivacyWarning([coin("a"), coin("b", "B links them."), coin("c")])).toBe(
      `${FIRST} B links them.`,
    );
  });

  it("says the first sentence once for a group without a note of its own", () => {
    expect(groupPrivacyWarning([BITCOIN_COIN, ...ACCOUNT_COIN_RECOVERY_ADAPTERS])).toBe(FIRST);
  });

  it("is absent where no coin has a group, as in the Dash Community Edition", () => {
    expect(groupPrivacyWarning([DASH_COIN])).toBeUndefined();
    expect(groupPrivacyWarning([BITCOIN_COIN, DASH_COIN, CARDANO_COIN])).toBeUndefined();
  });
});
