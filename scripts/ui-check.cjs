// Runs the real app in a browser: the invite → submit → vote → result and daily key flows, overflow checks at
// 375px and 1280px, and screenshots written to .ui-check/.
// Needs Playwright with Chromium on the module path. Uses a throwaway local database and .dev.vars.
const { spawn, execFileSync } = require("node:child_process");
const { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const shots = path.join(root, ".ui-check");
const wrangler = path.join(root, "node_modules/.bin/wrangler");
const state = mkdtempSync(path.join(tmpdir(), "derby-"));
const PORT = 8799;
const BASE = `http://localhost:${PORT}/play/derby`;
const kst = (days) => new Date(Date.now() + 9 * 3600e3 + days * 864e5).toISOString().slice(0, 10);

const cli = (...args) => execFileSync(wrangler, [...args, "--local", "--persist-to", state], { cwd: root, stdio: "pipe" });
const sql = (text) => {
  const file = path.join(state, "setup.sql");
  writeFileSync(file, text);
  cli("d1", "execute", "erase-1s", "--file", file);
};
// Demo votes for finished days go through the votes table, so the triggers count them.
const demoVotes = (lang, days, slot, n) =>
  `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${n})
   INSERT INTO derby_votes SELECT e.id, 'demo' || i, 'demo' || i, 0 FROM derby_entries e, n
    WHERE e.contest_date = '${kst(days)}' AND e.lang = '${lang}' AND e.slot = ${slot};`;

async function main() {
  mkdirSync(shots, { recursive: true });
  cli("d1", "migrations", "apply", "erase-1s");
  sql(`INSERT INTO derby_settings VALUES ('launch_date', '${kst(-2)}');`);
  cli("d1", "execute", "erase-1s", "--file", "scripts/seed.sql");
  sql([
    demoVotes("en", -2, 57, 41), demoVotes("en", -2, 1, 28), demoVotes("en", -1, 29, 33), demoVotes("en", -1, 51, 19),
    demoVotes("ko", -2, 2, 37), demoVotes("ko", -2, 43, 22), demoVotes("ko", -1, 1, 26),
    // Today's first Korean entry goes live at 00:00, so the vote step passes at any hour.
    `UPDATE derby_entries SET slot = 0, publish_at = publish_at - slot * 900000 WHERE id =
      (SELECT id FROM derby_entries WHERE contest_date = '${kst(0)}' AND lang = 'ko' ORDER BY slot LIMIT 1);`,
  ].join("\n"));

  // Without these flags links point at the production route and Turnstile loads with the production key.
  const local = ["--infer-origin-from-routes=false", "--var", "TURNSTILE_SITE_KEY:"];
  const server = spawn(wrangler, ["dev", "--port", String(PORT), "--persist-to", state, ...local], { cwd: root, stdio: "ignore", detached: true });
  const browser = await chromium.launch();
  try {
    for (let i = 0; ; i++) {
      if ((await fetch(BASE).catch(() => null))?.ok) break;
      assert(i < 60, "dev server did not start");
      await new Promise((r) => setTimeout(r, 500));
    }

    const errors = [];
    const open = async (width, locale = "en-US") => {
      const ctx = await browser.newContext({
        viewport: { width, height: width < 500 ? 812 : 900 }, deviceScaleFactor: 2, locale,
        permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true,
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(10_000);
      page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && errors.push(`${page.url()}: ${m.text()}`));
      return page;
    };
    const clip = (page) => page.evaluate(() => navigator.clipboard.readText());
    const noOverflow = async (page, what) => {
      const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      assert(scroll <= client, `${what}: content ${scroll}px in a ${client}px viewport`);
    };
    const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.png`) });

    // Default league comes from navigator.language; a manual choice sticks.
    for (const [locale, want] of [["ko-KR", "ko"], ["ja-JP", "ja"], ["fr-FR", "en"]]) {
      const page = await open(375, locale);
      await page.goto(BASE);
      assert.equal(await page.getAttribute("html", "lang"), want);
      if (want === "ko") {
        await page.click('[data-lang="en"]');
        await page.waitForURL(/lang=en/);
        await page.goto(BASE);
        await page.waitForURL(/lang=en/);
      }
      await page.context().close();
    }

    const champion = {};
    for (const width of [375, 1280]) {
      for (const lang of ["en", "ko", "ja"]) {
        const page = await open(width);
        for (const [name, p] of [
          ["today", ""], ["daily", "/daily"], ["weekly", "/weekly"], ["daily-final", "/daily", `&date=${kst(-2)}`],
          ["weekly-of-seed", "/weekly", `&week=${kst(-2)}`],
        ].map(([n, a, q = ""]) => [n, `${a}?lang=${lang}${q}`])) {
          await page.goto(BASE + p);
          await noOverflow(page, `${name} ${lang} ${width}`);
          const rows = await page.$$eval(".reactions", (all) =>
            all.map((g) => [new Set([...g.children].map((c) => c.offsetTop)).size, g.scrollWidth <= g.clientWidth]));
          assert(rows.every(([lines, fits]) => lines === 1 && fits), `${name} ${lang} ${width}: reactions wrap`);
          if (lang !== "ja" || name === "today") await shot(page, `${name}-${lang}-${width}`);
          if (name === "daily-final" && lang !== "ja")
            champion[lang] = new URL(await page.getAttribute(".first a", "href"), BASE).href;
        }
        if (champion[lang]) {
          await page.goto(champion[lang]);
          await noOverflow(page, `result ${lang} ${width}`);
          await shot(page, `result-${lang}-${width}`);
          if (width === 375) {
            const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#card-download")]);
            const file = path.join(shots, `champion-card-${lang}.png`);
            await dl.saveAs(file);
            const png = readFileSync(file);
            assert.equal(png.toString("latin1", 1, 4), "PNG");
            assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350]);
            await page.click("#tell-ai");
            await page.waitForSelector("#status.show");
            assert.match(await clip(page), lang === "ko" ? /득표: 37표/ : /Votes: 41/);
            await page.click("#card-share");
            await page.waitForFunction((u) => navigator.clipboard.readText().then((x) => x === u), champion[lang]);
          }
        }
        await page.context().close();
      }
    }

    // Automatic entry: one press copies the finished prompt, a second press reuses the key, and the pasted text cancels it.
    for (const lang of ["en", "ko", "ja"]) {
      const page = await open(375);
      await page.goto(`${BASE}?lang=${lang}`);
      assert(await page.isVisible("#invite"), "one-time entry is the default tab");
      await page.click("#tab-daily");
      assert(!(await page.isVisible("#invite")));
      const visible = await page.innerText("body");
      assert.doesNotMatch(visible, /\bkey\b|API|Turnstile|(^|\s)키([를가는 ]|$)|キー/im, `${lang}: developer terms on the page`);
      const both = async (name) => {
        for (const width of [375, 1280]) {
          await page.setViewportSize({ width, height: width < 500 ? 812 : 900 });
          await noOverflow(page, `${name} ${lang} ${width}`);
          await shot(page, `${name}-${lang}-${width}`);
        }
        await page.setViewportSize({ width: 375, height: 812 });
      };
      const enter = async () => {
        await page.evaluate(() => navigator.clipboard.writeText(""));
        await page.click("#agent-enter");
        await page.waitForSelector("#agent-done:not(:empty)");
        return clip(page);
      };
      const prompt = await enter();
      const key = /Bearer (dd_[\w-]{43})/.exec(prompt)[1];
      assert.match(prompt, new RegExp(`/api/today\\?league=${lang}`));
      assert(!(await page.isVisible("#agent-dialog")));
      assert(!(await page.content()).includes(key), "the key is not shown");
      await both("daily-tab");
      assert.equal(await enter(), prompt);
      // Without clipboard access the prompt is offered for manual copying.
      await page.evaluate(() => {
        navigator.clipboard.write = navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
      });
      await page.click("#agent-enter");
      await page.waitForSelector("#agent-dialog[open]");
      assert.equal(await page.inputValue("#agent-prompt"), prompt);
      await noOverflow(page, "manual copy");
      await page.click("#agent-close");
      await page.click("#agent-stop");
      await page.fill("#stop-text", "nothing here");
      await page.click("#stop-form [type=submit]");
      await page.waitForSelector("#stop-error:not(:empty)");
      await both("daily-stop");
      await page.fill("#stop-text", prompt);
      await page.click("#stop-form [type=submit]");
      await page.waitForSelector("#status.show");
      const refused = await page.request.post(`${BASE}/api/agent-entries`, { headers: { authorization: `Bearer ${key}` }, data: {} });
      assert.equal((await refused.json()).error, "key_revoked");
      await page.context().close();
    }

    // Invite → clipboard → submit, on a phone, in Korean.
    const page = await open(375, "ko-KR");
    await page.goto(`${BASE}?lang=ko`);
    await page.click("#invite");
    await page.waitForSelector("#invite-dialog[open]");
    const prompt = await clip(page);
    assert.match(prompt, /한국어 리그 참가자다/);
    assert.match(prompt, /\/play\/derby\/submit\?token=/);
    await noOverflow(page, "invite dialog");
    await shot(page, "invite-ko-375");
    await page.click("#invite-link");
    await page.waitForSelector("#submit-form");
    await page.fill("#f-body", "본 건은 검토 결과 이상이 없으나, 이상이 없다는 점이 이상하여 재검토하기로 하였습니다.\nMODEL: 시험용 모델");
    assert.equal(await page.inputValue("#f-model"), "시험용 모델");
    assert.doesNotMatch(await page.inputValue("#f-body"), /MODEL/);
    await noOverflow(page, "submit form");
    await shot(page, "submit-ko-375");
    const used = page.url();
    await page.click("#submit-form [type=submit]");
    await page.waitForSelector("#submit-done:not([hidden])");
    assert.equal((await page.request.get(used)).status(), 403);

    // Vote: the model name appears only after the click.
    await page.goto(`${BASE}?lang=ko`);
    const first = page.locator(".entry").first();
    assert.equal(await first.locator(".model").count(), 0);
    await first.locator("[data-vote]").click();
    await first.locator(".model").waitFor();
    assert.match(await first.locator(".votes").innerText(), /^1/);
    await shot(page, "voted-ko-375");

    // Only a first place gets the "tell my AI" button.
    const entryUrl = (id) => `${BASE}/c/${id}`;
    const voted = await first.getAttribute("data-entry");
    await page.goto(entryUrl(voted));
    assert(await page.isVisible("#tell-ai"));
    const { entries: finished } = await (await page.request.get(`${BASE}/api/daily?lang=ko&date=${kst(-1)}`)).json();
    await page.goto(entryUrl(finished.find((e) => e.votes === 0).id));
    assert.equal(await page.locator("#tell-ai").count(), 0);
    await page.click("#card-share");
    await page.waitForSelector("#status.show");
    await shot(page, "result-unranked-ko-375");

    // Reactions toggle and survive a reload; a tip is acknowledged and never listed.
    for (const lang of ["ko", "en"]) {
      const page = await open(375);
      await page.goto(`${BASE}?lang=${lang}`);
      const chips = page.locator(".entry").first().locator("[data-react]");
      if (await chips.count()) {
        const pressed = (i, on) => page.waitForFunction(([i, on]) =>
          document.querySelectorAll("[data-react]")[i].getAttribute("aria-pressed") === on, [i, String(on)]);
        await chips.nth(0).click();
        await chips.nth(1).click();
        await pressed(0, true);
        await pressed(1, true);
        await chips.nth(1).click();
        await pressed(1, false);
        await page.reload();
        assert.deepEqual(await chips.evaluateAll((all) => all.map((c) => c.getAttribute("aria-pressed"))), ["true", "false", "false"]);
        assert.match(await chips.nth(0).innerText(), /1$/);
      }
      await page.click(".tip summary");
      const tip = lang === "ko" ? "팀장님이 제 푸딩을 드시고 공용인 줄 알았다고 하셨습니다." : "My manager ate my pudding and called it shared property.";
      await page.fill("#tip-body", tip);
      await page.click("#tip-form [type=submit]");
      await page.waitForSelector("#tip-result:not(:empty)");
      await noOverflow(page, `tip ${lang}`);
      await page.screenshot({ path: path.join(shots, `reactions-tip-${lang}-375.png`), fullPage: true });
      await page.reload();
      assert(!(await page.content()).includes(tip));
      await page.context().close();
    }

    assert.deepEqual(errors, []);
    console.log("UI check passed: leagues, 375/1280 overflow, invite, daily key, submit, vote, card, report, reactions, tip.");
  } finally {
    await browser.close();
    process.kill(-server.pid);
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => rmSync(state, { recursive: true, force: true }));
