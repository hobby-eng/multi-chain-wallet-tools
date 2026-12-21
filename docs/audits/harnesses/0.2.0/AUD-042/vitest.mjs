import base from "../../../vitest.config.ts";
export default {
  ...base,
  test: { ...base.test, include: ["docs/audits/AUD-042-evidence/*.test.mjs"] },
};
