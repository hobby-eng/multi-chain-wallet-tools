import { it, expect } from "vitest";
import { Slip39 } from "../../../packages/recovery-backup/src/slip39.ts";
it("SLIP-39 result must not depend on group ordering", () => {
  const groups = Array.from({ length: 2 }, () => ({ memberThreshold: 2, memberCount: 3 }));
  function sample(tag, index) {
    let counter = 0;
    const secret = new Uint8Array(16).fill(tag);
    const randomBytes = (n) =>
      Uint8Array.from({ length: n }, (_, i) => (counter++ < 2 ? 24 : tag + counter * i) & 255);
    const shares = Slip39.create(secret, { groupThreshold: 1, groups, randomBytes })[index].slice(
      0,
      2,
    );
    expect(Slip39.recover(shares)).toEqual(secret);
    return shares;
  }
  const first = sample(10, 0),
    second = sample(45, 1);
  function result(groups) {
    try {
      return Slip39.recover(groups.flat())[0];
    } catch {
      return "rejected";
    }
  }
  const values = [result([first, second]), result([second, first])];
  console.log("SLIP-39 mixed groups", values);
  expect(values).toEqual(["rejected", "rejected"]);
});
