import type { BrowserContext, Page } from "@playwright/test";

/**
 * The V-09 leak recorder (TESTING.md §4, SECURITY.md §1), shared by V-09 and E-13. Test files
 * carry marker values (IDs, amounts); a marker in any request, websocket frame, console message,
 * cookie or browser store is a leak. Any off-site request, non-read request or request body
 * is a problem too, marker or not.
 */
export function leakChecker(markers: readonly string[]) {
  const leaks = (text: string) => markers.filter((m) => text.includes(m));

  /** Records every request, websocket frame and console message that carries a marker. */
  function recordLeaks(page: Page, context: BrowserContext, origin: string) {
    const problems: string[] = [];
    const seen = { requests: 0 };
    context.on("request", (r) => {
      seen.requests += 1;
      const url = r.url();
      if (url.startsWith("data:") || url.startsWith("blob:")) return;
      const where = `${r.method()} ${url}`;
      if (new URL(url).origin !== origin) problems.push(`off-site: ${where}`);
      if (!["GET", "HEAD"].includes(r.method()))
        problems.push(`not a read: ${where}`);
      if (r.postData()) problems.push(`has a body: ${where}`);
      const found = leaks(url + JSON.stringify(r.headers()));
      if (found.length) problems.push(`${found} in ${where}`);
    });
    page.on("websocket", (ws) =>
      ws.on("framesent", (f) => {
        const found = leaks(String(f.payload));
        if (found.length) problems.push(`${found} in websocket ${ws.url()}`);
      }),
    );
    page.on("console", (m) => {
      const found = leaks(m.text());
      if (found.length) problems.push(`${found} in console: ${m.text()}`);
    });
    return { problems, seen };
  }

  /** What the browser has stored for this origin; anything with a marker is a leak. */
  async function storageProblems(page: Page, context: BrowserContext) {
    const stored = await page.evaluate(async () => ({
      local: JSON.stringify({ ...localStorage }),
      session: JSON.stringify({ ...sessionStorage }),
      idb: indexedDB.databases
        ? (await indexedDB.databases()).map((d) => d.name ?? "")
        : [],
      caches: "caches" in self ? await caches.keys() : [],
    }));
    const problems: string[] = [];
    if (leaks(stored.local).length) problems.push("localStorage");
    if (leaks(stored.session).length) problems.push("sessionStorage");
    if (stored.idb.length) problems.push(`IndexedDB: ${stored.idb}`);
    if (stored.caches.length) problems.push(`Cache Storage: ${stored.caches}`);
    if (leaks(JSON.stringify(await context.cookies())).length)
      problems.push("cookies");
    return problems;
  }

  return { leaks, recordLeaks, storageProblems };
}
