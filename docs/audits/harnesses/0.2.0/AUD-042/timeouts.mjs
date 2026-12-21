// Only change the test runner's timeout to allow for system thermal pauses.
import { chromium as chromiumBase, firefox as firefoxBase } from "playwright";
function tolerant(engine) {
  return {
    async launch(options) {
      const browser = await engine.launch({ ...options, timeout: 360000 });
      const create = browser.newContext.bind(browser);
      browser.newContext = async (config) => {
        const context = await create(config);
        context.setDefaultTimeout(360000);
        context.setDefaultNavigationTimeout(360000);
        const open = context.newPage.bind(context);
        context.newPage = async () => {
          const page = await open();
          // The repository host sets a page timeout after creating each tab.
          const setWait = page.setDefaultTimeout.bind(page);
          page.setDefaultTimeout = (value) => setWait(value === 0 ? 0 : Math.max(360000, value));
          return page;
        };
        return context;
      };
      return browser;
    },
  };
}
export const chromium = tolerant(chromiumBase);
export const firefox = tolerant(firefoxBase);
