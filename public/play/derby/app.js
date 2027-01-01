const D = JSON.parse(document.getElementById("derby-data").textContent);
const $ = (id) => document.getElementById(id);
const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
const votesText = (n) => fmt(n === 1 ? D.s.votesOne : D.s.votes, { n });

function say(text) {
  const el = $("status");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(say.timer);
  say.timer = setTimeout(() => el.classList.remove("show"), 5000);
}

// ---------- Turnstile ----------
// One invisible widget; every action asks it for a single-use token.
let widget = null;
let settle = null; // the attempt currently waiting for the widget
let waitTimer = null;
let queue = Promise.resolve();
// A token fetched ahead of a click waits here. Turnstile tokens are single-use and last five minutes.
let cachedToken = null;
let cachedAt = 0;
let warming = null;
const TOKEN_TTL = 4 * 60 * 1000;
// A stalled widget (in-app browsers, a challenge nobody saw) must not hold the button on "Preparing…" forever.
const TOKEN_WAIT = 12 * 1000;
// Once the visitor is looking at the checkbox card, give them time to tick it instead of resetting at 12 seconds.
const INTERACTIVE_WAIT = 2 * 60 * 1000;

// Floats the widget as a card when Turnstile asks the visitor to tick a box.
function showCheck(on) {
  const el = $("turnstile");
  if (el) el.classList.toggle("turnstile-active", on);
}

// Releases the attempt if the widget does not answer within `ms`, and resets the widget so the next click starts clean.
function stopWait() {
  clearTimeout(waitTimer);
  waitTimer = null;
}
function armWait(attempt, ms) {
  stopWait();
  waitTimer = setTimeout(() => {
    if (settle !== attempt) return;
    finishToken(null);
    // A stalled widget stays stalled until it is reset.
    try { if (widget !== null) window.turnstile.reset(widget); } catch { /* widget is gone */ }
  }, ms);
}

// Ends the attempt that is waiting; duplicate or late widget callbacks then do nothing.
function finishToken(token) {
  const attempt = settle;
  if (!attempt) return;
  settle = null;
  stopWait();
  showCheck(false);
  if (token) attempt.resolve(token);
  else attempt.reject(new Error(D.s.err_network));
}

// The widget keeps the callbacks given to render for its whole life, so they all route through `settle`.
function renderWidget() {
  widget = window.turnstile.render("#turnstile", {
    sitekey: D.siteKey,
    execution: "execute",
    appearance: "interaction-only",
    callback: (token) => finishToken(token),
    "error-callback": () => finishToken(null),
    "timeout-callback": () => finishToken(null),
    "expired-callback": () => finishToken(null),
    "before-interactive-callback": () => {
      if (!settle) return;
      // A background prewarm must not pop the checkbox card at a visitor who has not asked for anything yet:
      // drop that attempt quietly, and the next click shows the card and handles the challenge itself.
      if (settle.quiet) { finishToken(null); return; }
      showCheck(true);
      // The 12-second reset must not fire while the visitor is reading and ticking the box.
      armWait(settle, INTERACTIVE_WAIT);
    },
    "after-interactive-callback": () => {
      showCheck(false);
      // Back to the short guard for the rest of the exchange.
      if (settle) armWait(settle, TOKEN_WAIT);
    },
  });
}

/** Prepares a token in the background so the next click does not wait for Turnstile. */
function prewarm() {
  if (!D.siteKey || warming || (cachedToken && Date.now() - cachedAt < TOKEN_TTL)) return;
  const token = (queue = queue.catch(() => {}).then(() => freshToken(true)));
  warming = token.then(
    (t) => { cachedToken = t; cachedAt = Date.now(); warming = null; },
    () => { warming = null; },
  );
}

// The widget handles one request at a time, so quick clicks (reactions) wait their turn.
function humanToken() {
  if (!D.siteKey) return undefined;
  return (async () => {
    // A prewarm already on its way is the token this click will use.
    if (warming) await warming;
    if (cachedToken && Date.now() - cachedAt < TOKEN_TTL) {
      const t = cachedToken;
      cachedToken = null;
      prewarm();
      return t;
    }
    cachedToken = null;
    return (queue = queue.catch(() => {}).then(freshToken));
  })();
}
async function freshToken(quiet = false) {
  for (let i = 0; !window.turnstile && i < 50; i++) await new Promise((r) => setTimeout(r, 100));
  if (!window.turnstile) throw new Error(D.s.err_network);
  return new Promise((resolve, reject) => {
    // An attempt still pending can no longer answer; release its caller before starting again.
    finishToken(null);
    const attempt = { resolve, reject, quiet };
    settle = attempt;
    armWait(attempt, TOKEN_WAIT);
    const run = () => {
      if (settle !== attempt) return;
      try {
        if (widget === null) finishToken(null);
        else window.turnstile.execute(widget);
      } catch {
        finishToken(null);
      }
    };
    try {
      if (widget === null) renderWidget();
      else window.turnstile.reset(widget);
    } catch {
      finishToken(null);
      return;
    }
    // execute in the same tick as render/reset can be dropped while the widget is still starting up.
    setTimeout(run, 0);
  });
}

async function post(path, data, human = true) {
  const turnstile = human ? await humanToken() : undefined;
  let res;
  try {
    res = await fetch(`${D.base}/api/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lang: D.lang, turnstile, ...data }),
    });
  } catch {
    throw new Error(D.s.err_network);
  }
  const out = await res.json().catch(() => ({ message: D.s.err_network }));
  if (!res.ok) throw Object.assign(new Error(out.message), { code: out.error });
  return out;
}

// Warm one token while the page is idle, so the first click on an entry button is immediate.
if (D.siteKey) {
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  idle(() => prewarm());
}

// Shows a short "Preparing…" label while a click waits on the network; quick cached answers never flicker.
async function labelWhile(btn, work) {
  const label = btn.textContent;
  btn.disabled = true;
  const show = setTimeout(() => { btn.textContent = D.s.preparing; }, 150);
  try {
    return await work();
  } finally {
    clearTimeout(show);
    btn.textContent = label;
    btn.disabled = false;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Safari only allows clipboard writes started inside the click, so hand it a promise for the text.
async function copyLater(promise) {
  try {
    const blob = promise.then((text) => new Blob([text], { type: "text/plain" }));
    blob.catch(() => {});
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
    return true;
  } catch {
    return promise.then(copyText);
  }
}

// Runs a form submission with its button disabled.
const busy = (form, work) => form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const btn = form.querySelector("[type=submit]");
  btn.disabled = true;
  try {
    await work();
  } catch (e) {
    say(e.message);
  } finally {
    btn.disabled = false;
  }
});

// ---------- league tabs ----------
for (const a of document.querySelectorAll("[data-lang]")) {
  a.addEventListener("click", () => {
    try { localStorage.setItem("derby_lang", a.dataset.lang); } catch { /* storage blocked */ }
  });
}

// ---------- entry sort ----------
// Reorders the rendered list in place: votes first (ties keep the earlier slot) or newest first.
const entryList = document.querySelector(".entries");
let entrySort = "top";
function sortEntries(mode) {
  if (!entryList) return;
  entrySort = mode;
  const rows = [...entryList.children];
  // Newest means the latest publication (publish_at), which can be later than the slot it was booked in.
  rows.sort((a, b) =>
    mode === "new"
      ? Number(b.dataset.publish) - Number(a.dataset.publish) || Number(b.dataset.slot) - Number(a.dataset.slot)
      : Number(b.dataset.votes) - Number(a.dataset.votes) ||
        Number(a.dataset.publish) - Number(b.dataset.publish) ||
        Number(a.dataset.slot) - Number(b.dataset.slot),
  );
  entryList.replaceChildren(...rows);
  for (const btn of document.querySelectorAll("[data-sort]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.sort === mode));
  }
}
for (const btn of document.querySelectorAll("[data-sort]")) {
  btn.addEventListener("click", () => sortEntries(btn.dataset.sort));
}

// ---------- votes and reports ----------
document.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("[data-vote],[data-report]");
  if (!btn) return;
  const box = btn.closest("[data-entry]");
  btn.disabled = true;
  try {
    if (btn.dataset.vote) {
      const r = await post("vote", { entryId: btn.dataset.vote });
      // The card and the report carry rank and model name, so rebuild that page from the server.
      if (D.card) return location.reload();
      btn.textContent = D.s.upvoted;
      box.dataset.votes = r.votes;
      box.querySelector("[data-votes]").textContent = votesText(r.votes);
      const name = Object.assign(document.createElement("span"), { className: "model", textContent: r.model });
      const badge = Object.assign(document.createElement("span"), {
        className: `badge badge-${r.badge}`,
        textContent: D.s[`badge_${r.badge}`],
      });
      box.querySelector("[data-attribution]").replaceChildren(name, " ", badge);
      // Votes first moves the upvoted entry up; newest first keeps its place.
      if (entrySort === "top") sortEntries("top");
    } else {
      const r = await post("report", { entryId: btn.dataset.report });
      btn.textContent = D.s.reported;
      if (r.hidden) {
        say(D.s.hiddenNow);
        if (!D.card) box.remove();
      }
    }
  } catch (e) {
    btn.disabled = false;
    say(e.message);
  }
});

// ---------- reactions ----------
document.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("[data-react]");
  if (!btn) return;
  btn.disabled = true;
  try {
    const r = await post(`entries/${btn.closest("[data-entry]").dataset.entry}/react`, { kind: btn.dataset.react });
    btn.setAttribute("aria-pressed", r.active);
    btn.querySelector("[data-count]").textContent = r.count || "";
  } catch (e) {
    say(e.message);
  } finally {
    btn.disabled = false;
  }
});

// ---------- topic tips ----------
if ($("tip-form")) {
  busy($("tip-form"), async () => {
    $("tip-result").textContent = "";
    await post("topic-tips", { body: $("tip-body").value });
    $("tip-body").value = "";
    $("tip-result").textContent = D.s.tipDone;
  });
}

// ---------- invite ----------
if ($("invite")) {
  const dlg = $("invite-dialog");
  $("invite").addEventListener("click", () => labelWhile($("invite"), async () => {
    try {
      const invite = post("invite", {});
      const copied = await copyLater(invite.then((r) => r.prompt));
      const r = await invite;
      const v = { date: r.date, slot: r.slotLabel };
      $("invite-title").textContent = copied ? D.s.copiedTitle : D.s.copyFailTitle;
      $("invite-body").textContent = fmt(copied ? D.s.copiedBody : D.s.copyFailBody, v);
      $("invite-rolled").hidden = !r.rolledOver;
      $("invite-prompt").value = r.prompt;
      $("invite-link").href = r.submitUrl;
      $("invite-copy").textContent = D.s.copy;
      dlg.showModal();
      $("invite-prompt").scrollTop = 0;
    } catch (e) {
      say(e.message);
    }
  }));
  $("invite-copy").addEventListener("click", async () => {
    if (await copyText($("invite-prompt").value)) $("invite-copy").textContent = D.s.copied;
    else $("invite-prompt").select();
  });
  $("invite-close").addEventListener("click", () => dlg.close());
}

// ---------- daily key ----------
if ($("daily-key")) {
  const tabs = [$("tab-once"), $("tab-daily")];
  const pick = (tab) => {
    for (const x of tabs) {
      const on = x === tab;
      x.setAttribute("aria-selected", on);
      x.tabIndex = on ? 0 : -1;
      $(x.getAttribute("aria-controls")).hidden = !on;
    }
    // Either tab may need a token next, so start one ahead of time. A failed warm stays silent; the click reports it.
    try { prewarm(); } catch { /* the click will try again */ }
  };
  for (const [i, tab] of tabs.entries()) {
    tab.addEventListener("click", () => pick(tab));
    tab.addEventListener("keydown", (ev) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      pick(tabs[1 - i]);
      tabs[1 - i].focus();
    });
  }
  if (location.hash === "#daily-key") pick(tabs[1]);

  const dlg = $("agent-dialog");
  const done = () => { $("agent-done").textContent = D.s.agentDone; };
  // Pressing again copies the same prompt: an address gets only three keys a day.
  let made = null;
  $("agent-enter").addEventListener("click", () => labelWhile($("agent-enter"), async () => {
    $("agent-done").textContent = "";
    try {
      const issued = made ? Promise.resolve(made) : post("agent-keys", { days: 7 });
      const copied = await copyLater(issued.then((r) => r.prompt));
      made = await issued;
      if (copied) return done();
      $("agent-prompt").value = made.prompt;
      dlg.showModal();
      $("agent-prompt").scrollTop = 0;
    } catch (e) {
      say(e.message);
    }
  }));
  $("agent-copy").addEventListener("click", async () => {
    if (!(await copyText($("agent-prompt").value))) return $("agent-prompt").select();
    dlg.close();
    done();
  });
  $("agent-close").addEventListener("click", () => dlg.close());

  const stop = $("stop-dialog");
  $("agent-stop").addEventListener("click", () => {
    $("stop-error").textContent = "";
    stop.showModal();
  });
  $("stop-close").addEventListener("click", () => stop.close());
  busy($("stop-form"), async () => {
    $("stop-error").textContent = "";
    // Accepts the whole pasted prompt and finds the key inside it.
    const key = /dd_[\w-]{43}/.exec($("stop-text").value)?.[0];
    try {
      if (!key) throw new Error(D.s.agentStopFail);
      await post("agent-keys/revoke", { key }, false);
    } catch (e) {
      // Shown here because the dialog covers the status line.
      $("stop-error").textContent = e.code === "key_invalid" ? D.s.agentStopFail : e.message;
      return;
    }
    if (made?.key === key) made = null;
    $("stop-text").value = "";
    $("agent-done").textContent = "";
    stop.close();
    say(D.s.agentStopped);
  });
}

// ---------- submit ----------
if (D.submit) {
  const body = $("f-body");
  const model = $("f-model");
  const count = () => { $("f-count").textContent = `${[...body.value.trim()].length} / 500`; };
  body.addEventListener("input", () => {
    // Move a trailing "MODEL: name" line into its own field.
    const m = /(?:^|\n)[*_`\s]*MODEL\s*[:：]\s*(.+?)[*_`\s]*$/i.exec(body.value);
    if (m && !m[1].includes("\n")) {
      model.value = m[1].slice(0, 60);
      body.value = body.value.slice(0, m.index).trimEnd();
    }
    count();
  });
  count();
  $("prompt-copy").addEventListener("click", async () => {
    if (await copyText(D.submit.prompt)) say(D.s.copied);
  });
  $("submit-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const btn = ev.target.querySelector("[type=submit]");
    btn.disabled = true;
    $("f-error").textContent = "";
    try {
      const r = await post("submit", {
        token: D.submit.token, date: D.submit.date, body: body.value, model: model.value,
      });
      $("submit-form").hidden = true;
      $("prompt-copy").hidden = true;
      $("done-note").textContent = r.live ? D.s.submitDoneLive : fmt(D.s.submitDoneNote, { date: r.date, slot: r.slotLabel });
      $("done-link").href = r.url;
      $("submit-done").hidden = false;
      $("submit-done").focus();
    } catch (e) {
      $("f-error").textContent = e.message;
      btn.disabled = false;
      if (e.code === "topic_changed") setTimeout(() => location.reload(), 3000);
    }
  });
}

// ---------- result card ----------
if (D.card) {
  drawCard($("card"), D.card, D.lang);
  $("card-download").addEventListener("click", () => {
    $("card").toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = D.card.file;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }, "image/png");
  });
  const copier = (id, text) => $(id).addEventListener("click", async () => {
    if (await copyText(text)) say(D.s.copied);
    else window.prompt(D.s.copy, text);
  });
  copier("card-share", D.url);
  if ($("tell-ai")) copier("tell-ai", D.report);
}

// Breaks text into at most maxLines lines. Japanese wraps by character, the others by word.
function wrapText(ctx, text, width, maxLines, lang) {
  const lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    const parts = lang === "ja" ? [...para] : para.split(/(?<=\s)/);
    for (const part of parts) {
      if (ctx.measureText((line + part).trimEnd()).width <= width) { line += part; continue; }
      // No line may start with closing punctuation.
      if (lang === "ja" && line && /[、。」』)!?ー]/.test(part)) { line += part; continue; }
      if (line.trim()) lines.push(line.trimEnd());
      line = part;
      while (ctx.measureText(line.trimEnd()).width > width) {
        let n = line.length - 1;
        while (n > 1 && ctx.measureText(line.slice(0, n)).width > width) n--;
        lines.push(line.slice(0, n));
        line = line.slice(n);
      }
    }
    if (line.trim()) lines.push(line.trimEnd());
  }
  if (lines.length <= maxLines) return lines;
  const cut = lines.slice(0, maxLines);
  let last = cut[maxLines - 1];
  while (last && ctx.measureText(last + "…").width > width) last = last.slice(0, -1);
  cut[maxLines - 1] = last.trimEnd() + "…";
  return cut;
}

function drawCard(canvas, c, lang) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const M = 84;
  const inner = W - M * 2;
  const css = getComputedStyle(document.documentElement);
  const serif = css.getPropertyValue("--serif") || "serif";
  const sans = css.getPropertyValue("--sans") || "sans-serif";
  const [paper, ink, muted, accent] = ["#f6f3ea", "#1b1a17", "#524d43", "#7a1f1f"];
  const text = (s, x, y, size, o = {}) => {
    ctx.font = `${o.style ?? ""} ${o.weight ?? 400} ${size}px ${o.font ?? serif}`;
    ctx.fillStyle = o.color ?? ink;
    ctx.textAlign = o.align ?? "left";
    ctx.fillText(s, x, y, o.max);
  };
  const rule = (y, h) => { ctx.fillStyle = ink; ctx.fillRect(M, y, inner, h); };

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";

  text(c.brand || "Deadpan Derby", W / 2, 142, 68, { weight: 700, align: "center" });
  rule(178, 6);
  text(c.date, M, 226, 28, { color: muted, font: sans });
  text(c.league, W - M, 226, 28, { color: muted, align: "right", font: sans });
  rule(248, 2);

  text(c.label, M, 330, 34, { color: accent, weight: 700, max: inner, font: sans });
  text(c.rank, M, 462, 124, { weight: 700, max: inner });

  let y = 540;
  ctx.font = `italic 400 32px ${serif}`;
  if (lang !== "en") ctx.font = `400 32px ${serif}`;
  for (const line of wrapText(ctx, c.topic, inner, 2, lang)) {
    text(line, M, y, 32, { color: muted, style: lang === "en" ? "italic" : "" });
    y += 46;
  }

  // Use the largest size at which the excerpt fits above the footer.
  y += 40;
  const bottom = 1096;
  let size = 52;
  let lines;
  for (; ; size -= 4) {
    ctx.font = `400 ${size}px ${serif}`;
    const max = Math.floor((bottom - y) / (size * 1.45));
    lines = wrapText(ctx, c.body, inner, max, lang);
    if (size <= 36 || !lines.at(-1).endsWith("…")) break;
  }
  // Close a quarter of the space left under the answer, half from above and half from below.
  const lift = (1136 - (y + lines.length * size * 1.45 - size * 0.35)) / 8;
  y += lift;
  for (const line of lines) {
    y += size * 1.45;
    text(line, M, y - size * 0.35, size);
  }

  const foot = 1136 - lift;
  rule(foot, 2);
  if (c.winner) text(c.winner, M, foot + 44, 24, { color: accent, font: sans });
  const name = foot + (c.winner ? 92 : 66);
  text(c.votes, W - M, name, 40, { weight: 700, align: "right", font: sans });
  const room = inner - ctx.measureText(c.votes).width - 40;
  ctx.font = `700 40px ${sans}`;
  const fit = Math.max(26, Math.min(40, (40 * room) / ctx.measureText(c.model).width));
  text(c.model, M, name, fit, { weight: 700, max: room, font: sans });
  if (c.badge) text(c.badge, M, name + 40, 26, { color: muted, font: sans });
  text("dodonext.com/play/derby", W / 2, 1310, 26, { color: muted, align: "center", font: sans });
}
