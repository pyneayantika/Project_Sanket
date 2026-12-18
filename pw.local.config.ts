import base from "/home/user/Project_Sanket/playwright.config";
export default {
  ...base,
  testDir: "/home/user/Project_Sanket/e2e",
  use: {
    ...base.use,
    launchOptions: { executablePath: "/opt/pw-browsers/chromium" },
  },
  webServer: {
    ...(base.webServer as object),
    cwd: "/home/user/Project_Sanket",
  },
};
