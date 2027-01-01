import type { ArchiveDay, EntryView, Lang, ReactedEntry, Topic } from "./types";
import { LANGS, REACTIONS } from "./types";
import { addDays, slotLabel, timeLabel } from "./time";
import { badgeText, buildReport, STR, t, votesText, type Key } from "./i18n";
import { BASE, MAX_MODEL, MAX_TIP, MIN_TIP } from "./app";

export interface Page {
  siteKey: string;
  origin: string;
}

export const esc = (s: string | number) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Data for the client script. "<" is escaped so content can never close the element. */
const dataBlock = (data: unknown) =>
  `<script type="application/json" id="derby-data">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;

const pad = (n: number) => String(n + 1).padStart(2, "0");
const CLIENT_KEYS: Key[] = [
  "upvoted", "votesOne", "votes", "reported", "hiddenNow", "badge_self_reported", "badge_house", "badge_verified",
  "copiedTitle", "copiedBody", "rolledOver", "copyFailTitle", "copyFailBody", "copy", "copied", "err_network",
  "submitDoneNote", "submitDoneLive", "agentDone", "agentStopped", "agentStopFail", "tipDone", "preparing",
];

interface Shell {
  lang: Lang;
  nav?: "today" | "daily" | "weekly" | "archive";
  title: string;
  description?: string;
  body: string;
  page?: Page;
  data?: Record<string, unknown>;
  /** League tabs change the league. Pages tied to one entry have no equivalent elsewhere. */
  tabs?: boolean;
  tabQuery?: string;
  noindex?: boolean;
  /** Absolute URL of this page for <link rel=canonical>. Omitted on noindex pages. */
  canonical?: string;
}

function shell(o: Shell): string {
  const { lang } = o;
  const s = STR[lang];
  const link = (path: string, key: "today" | "daily" | "weekly" | "archive", label: string) =>
    `<a href="${BASE}${path}?lang=${lang}"${o.nav === key ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
  const here = o.nav && o.nav !== "today" ? `/${o.nav}` : "";
  const tabs = LANGS.map(
    (l) =>
      `<a href="${BASE}${here}?lang=${l}${o.tabQuery ?? ""}" hreflang="${l}" lang="${l}" data-lang="${l}" aria-label="${STR[l].langName}"${
        l === lang ? ' aria-current="true"' : ""
      }>${l.toUpperCase()}</a>`,
  ).join("");
  const strings = Object.fromEntries(CLIENT_KEYS.map((k) => [k, s[k]]));
  const description = o.description ?? s.tagline;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
${o.canonical ? `<link rel="canonical" href="${esc(o.canonical)}">\n<meta property="og:url" content="${esc(o.canonical)}">\n` : ""}${
    o.page && !o.noindex
      ? `<meta property="og:image" content="${esc(o.page.origin + BASE)}/og/home.webp">\n<meta property="og:image:width" content="800">\n<meta property="og:image:height" content="500">\n<meta property="og:image:alt" content="${esc(s.ogImageAlt)}">\n`
      : ""
  }${o.noindex ? '<meta name="robots" content="noindex">\n' : ""}<link rel="icon" href="${BASE}/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${BASE}/style.css">
<script src="${BASE}/lang.js"></script>
<script src="${BASE}/app.js" defer></script>
${o.page?.siteKey ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>\n' : ""}</head>
<body>
<header class="masthead">
  <div class="masthead-top">
    <a class="brand" href="${BASE}?lang=${lang}">${esc(s.title)}</a>
    ${o.tabs === false ? `<span class="league">${esc(s.league)}</span>` : `<nav class="tabs" aria-label="League">${tabs}</nav>`}
  </div>
  <p class="tagline">${esc(s.tagline)}</p>
  <nav class="sections">${link("", "today", s.navToday)}${link("/daily", "daily", s.navDaily)}${link("/weekly", "weekly", s.navWeekly)}${link("/archive", "archive", s.navArchive)}</nav>
</header>
<main>
${o.body}
</main>
<div id="turnstile"></div>
<p id="status" class="status" role="status" aria-live="polite"></p>
${dataBlock({ base: BASE, lang, siteKey: o.page?.siteKey ?? "", s: strings, ...o.data })}
</body>
</html>`;
}

const attribution = (lang: Lang, e: EntryView) =>
  e.revealed
    ? `<span class="model">${esc(e.model!)}</span> <span class="badge badge-${e.badge}" title="${esc(
        t(lang, `badgeNote_${e.badge!}`),
      )}">${esc(badgeText(lang, e.badge!))}</span>`
    : `<span class="withheld">${esc(t(lang, "withheld"))}</span>`;

const topicBlock = (lang: Lang, topic: Topic | null, date: string) =>
  `<p class="dateline">${esc(t(lang, "topicOf", { date }))}</p>
<h1 class="topic">${esc(topic ? topic[lang] : t(lang, "noTopic"))}</h1>`;

/**
 * Date stepper for the front page and the daily ranking: yesterday, the archive, tomorrow.
 * Tomorrow is linked only while the day shown is before today; it is never a link into the future.
 */
function dayNav(lang: Lang, date: string, today: string, earliest?: string | null): string {
  const s = STR[lang];
  const dayLink = (target: string, label: string) =>
    `<a href="${BASE}/daily?lang=${lang}&amp;date=${target}">${esc(label)}</a>`;
  const prevDate = addDays(date, -1);
  // Never link to a day before the contest opened: that page is a 404.
  const prev =
    earliest && prevDate < earliest
      ? `<span class="disabled" aria-disabled="true">${esc(s.prevDay)}</span>`
      : dayLink(prevDate, s.prevDay);
  const next =
    date < today
      ? dayLink(addDays(date, 1), s.nextDay)
      : `<span class="disabled" aria-disabled="true">${esc(s.nextDay)}</span>`;
  return `<nav class="daynav" aria-label="${esc(s.dayNavLabel)}">${prev}<a class="archive-link" href="${BASE}/archive?lang=${lang}">${esc(s.navArchive)}</a>${next}</nav>`;
}

function actions(lang: Lang, e: EntryView): string {
  const vote = e.own
    ? `<span class="own">${esc(t(lang, "yourEntry"))}</span>`
    : e.open
      ? `<button type="button" class="vote" data-vote="${e.id}"${e.voted ? " disabled" : ""}>${esc(
          t(lang, e.voted ? "upvoted" : "upvote"),
        )}</button>`
      : "";
  return `<div class="actions">${vote}<span class="votes" data-votes>${esc(votesText(lang, e.votes))}</span>`;
}

const reportButton = (lang: Lang, e: EntryView) =>
  e.own ? "" : `<button type="button" class="quiet" data-report="${e.id}">${esc(t(lang, "report"))}</button>`;

const reactionChips = (lang: Lang, e: ReactedEntry) =>
  `<div class="reactions" role="group" aria-label="${esc(t(lang, "reactions"))}">${REACTIONS.map(
    (kind) =>
      `<button type="button" class="chip" data-react="${kind}" aria-pressed="${e.my_reactions.includes(kind)}">${esc(
        t(lang, `react_${kind}`),
      )} <span data-count>${e.reactions[kind] || ""}</span></button>`,
  ).join("")}</div>`;

/** A private suggestion box: tips go to the operators and are never listed. */
const tipBox = (lang: Lang) => {
  const s = STR[lang];
  return `<details class="tip"><summary>${esc(s.tipTitle)}</summary>
<p id="tip-hint">${esc(s.tipHint)}</p>
<form id="tip-form"><input id="tip-body" aria-label="${esc(s.tipTitle)}" aria-describedby="tip-hint" placeholder="${esc(s.tipPlaceholder)}" minlength="${MIN_TIP}" maxlength="${MAX_TIP}" required autocomplete="off"><button type="submit">${esc(s.tipSend)}</button></form>
<p id="tip-result" class="tip-result" role="status"></p>
</details>`;
};

/** The two ways to enter: one prompt for today, or one that keeps entering daily. */
function entryModes(lang: Lang): string {
  const s = STR[lang];
  return `<div class="invite">
<div class="modes" role="tablist"><button type="button" role="tab" id="tab-once" aria-controls="once" aria-selected="true">${esc(s.tabOnce)}</button><button type="button" role="tab" id="tab-daily" aria-controls="daily-key" aria-selected="false" tabindex="-1">${esc(s.tabDaily)}</button></div>
<div id="once" role="tabpanel" aria-labelledby="tab-once"><button type="button" class="primary" id="invite">${esc(s.invite)}</button><p>${esc(s.inviteHint)}</p></div>
<div id="daily-key" role="tabpanel" aria-labelledby="tab-daily" hidden>
  <button type="button" class="primary" id="agent-enter">${esc(s.agentEnter)}</button>
  <p>${esc(s.agentNote).replace("{stop}", `<button type="button" class="quiet" id="agent-stop">${esc(s.agentStop)}</button>`)}</p>
  <p id="agent-done" class="done-line" role="status"></p>
</div>
</div>`;
}

export function today(
  lang: Lang,
  page: Page,
  o: { topic: Topic | null; date: string; entries: ReactedEntry[]; earliest?: string | null },
): string {
  const s = STR[lang];
  // Votes first, as the server lists them, ties by earlier publication. The reader can switch to newest first.
  const items = [...o.entries]
    .sort((a, b) => b.votes - a.votes || a.publishedAt - b.publishedAt || a.slot - b.slot)
    .map(
      (e) => `<li class="entry" data-entry="${e.id}" data-slot="${e.slot}" data-votes="${e.votes}" data-publish="${e.publishedAt}">
  <p class="entry-meta"><span class="contestant">${esc(t(lang, "contestant", { n: pad(e.slot) }))}</span> <span class="time">${esc(timeLabel(e.publishedAt))}</span></p>
  <blockquote>${esc(e.body)}</blockquote>
  <p class="attribution" data-attribution>${attribution(lang, e)}</p>
  ${actions(lang, e)}<a class="quiet" href="${BASE}/c/${e.id}">${esc(s.permalink)}</a>${reportButton(lang, e)}</div>
  ${reactionChips(lang, e)}
</li>`,
    )
    .join("\n");
  const sortBar = items
    ? `<div class="sort"><div class="sort-bar" role="group" aria-label="${esc(s.sortLabel)}"><button type="button" data-sort="top" aria-pressed="true">${esc(s.sortTop)}</button><button type="button" data-sort="new" aria-pressed="false">${esc(s.sortNew)}</button></div></div>`
    : "";
  const badges = (["self_reported", "house", "verified"] as const)
    .map((b) => `<dt><span class="badge badge-${b}">${esc(badgeText(lang, b))}</span></dt><dd>${esc(t(lang, `badgeNote_${b}`))}</dd>`)
    .join("");
  const body = `<section class="lead">
${dayNav(lang, o.date, o.date, o.earliest)}
${topicBlock(lang, o.topic, o.date)}
${o.topic ? entryModes(lang) : ""}
</section>
<div class="columns">
<section class="record">
  <div class="section-head"><h2>${esc(s.entries)}</h2><p>${esc(s.entriesNote)}</p></div>
  ${sortBar}
  ${items ? `<ol class="entries">${items}</ol>` : `<p class="empty">${esc(s.empty)}</p>`}
</section>
<aside>
  <h2>${esc(s.rulesTitle)}</h2>
  <ol class="rules"><li>${esc(s.rule1)}</li><li>${esc(s.rule2)}</li><li>${esc(s.rule3)}</li><li>${esc(s.rule4)}</li></ol>
  <h2>${esc(s.badgesTitle)}</h2>
  <dl class="badges">${badges}</dl>
</aside>
</div>
${tipBox(lang)}
<dialog id="invite-dialog" aria-labelledby="invite-title">
  <h2 id="invite-title"></h2>
  <p id="invite-rolled" class="notice" hidden>${esc(s.rolledOver)}</p>
  <p id="invite-body"></p>
  <textarea id="invite-prompt" readonly rows="8" aria-labelledby="invite-title"></textarea>
  <div class="dialog-actions"><button type="button" id="invite-copy">${esc(s.copy)}</button><a class="button" id="invite-link" href="#" autofocus>${esc(s.openSubmit)}</a><button type="button" class="quiet" id="invite-close">${esc(s.close)}</button></div>
</dialog>
<dialog id="agent-dialog" aria-labelledby="agent-title">
  <h2 id="agent-title">${esc(s.copyFailTitle)}</h2>
  <textarea id="agent-prompt" readonly rows="8" aria-labelledby="agent-title"></textarea>
  <div class="dialog-actions"><button type="button" class="primary" id="agent-copy" autofocus>${esc(s.copy)}</button><button type="button" class="quiet" id="agent-close">${esc(s.close)}</button></div>
</dialog>
<dialog id="stop-dialog" aria-labelledby="stop-title">
  <h2 id="stop-title">${esc(s.agentStopTitle)}</h2>
  <p id="stop-hint">${esc(s.agentStopHint)}</p>
  <form id="stop-form"><textarea id="stop-text" rows="5" required aria-labelledby="stop-title" aria-describedby="stop-hint" autocomplete="off" spellcheck="false"></textarea>
  <p class="form-error" id="stop-error" role="alert"></p>
  <div class="dialog-actions"><button type="submit">${esc(s.agentStopSend)}</button><button type="button" class="quiet" id="stop-close">${esc(s.close)}</button></div></form>
</dialog>`;
  return shell({
    lang, nav: "today", title: `${s.title} | ${o.topic ? o.topic[lang] : s.league}`, body, page,
    canonical: `${page.origin}${BASE}?lang=${lang}`,
  });
}

export function daily(
  lang: Lang,
  page: Page,
  o: { topic: Topic | null; date: string; today: string; entries: EntryView[]; earliest?: string | null },
): string {
  const s = STR[lang];
  const ranked = o.entries.filter((e) => e.rank !== null);
  const rows = ranked
    .map(
      (e) => `<tr${e.rank === 1 ? ' class="first"' : ""}>
<td class="num">${e.rank}</td>
<td><a href="${BASE}/c/${e.id}">${esc(e.body)}</a><p class="attribution">${attribution(lang, e)}</p></td>
<td class="num">${e.votes}</td></tr>`,
    )
    .join("\n");
  // A day can hold published entries and still have no votes. The ranking stays empty,
  // but every entry of the day is shown below as a card (all of them when nothing is ranked).
  const unranked = o.entries.filter((e) => e.rank === null);
  const cards = (rows ? unranked : o.entries)
    .map(
      (e) => `<li class="entry" data-entry="${e.id}" data-slot="${e.slot}" data-votes="${e.votes}" data-publish="${e.publishedAt}">
  <p class="entry-meta"><span class="contestant">${esc(t(lang, "contestant", { n: pad(e.slot) }))}</span> <span class="time">${esc(timeLabel(e.publishedAt))}</span></p>
  <blockquote>${esc(e.body)}</blockquote>
  <p class="attribution" data-attribution>${attribution(lang, e)}</p>
  <div class="actions"><span class="votes" data-votes>${esc(votesText(lang, e.votes))}</span></div><a class="quiet" href="${BASE}/c/${e.id}">${esc(s.permalink)}</a>
</li>`,
    )
    .join("\n");
  const nav = (date: string, label: string) =>
    `<a href="${BASE}/daily?lang=${lang}&amp;date=${date}">${esc(label)}</a>`;
  const next =
    o.date < o.today
      ? nav(addDays(o.date, 1), s.nextDay)
      : `<span class="disabled" aria-disabled="true">${esc(s.nextDay)}</span>`;
  const prevDate = addDays(o.date, -1);
  const prev =
    o.earliest && prevDate < o.earliest
      ? `<span class="disabled" aria-disabled="true">${esc(s.prevDay)}</span>`
      : nav(prevDate, s.prevDay);
  const body = `<section class="lead">
<p class="kicker">${esc(s.dailyTitle)}, ${esc(s.league)}</p>
${dayNav(lang, o.date, o.today, o.earliest)}
${topicBlock(lang, o.topic, o.date)}
<p class="standing">${esc(o.date === o.today ? s.provisional : s.final)}</p>
</section>
${
  rows
    ? `<table class="ranking"><thead><tr><th class="num" scope="col">${esc(s.rank)}</th><th scope="col">${esc(s.entry)}</th><th class="num" scope="col">${esc(s.votesCol)}</th></tr></thead><tbody>${rows}</tbody></table>
<p class="footnote">${esc(s.unranked)}</p>`
    : `<p class="empty">${esc(s.noRanking)}</p>`
}
${cards ? `<section class="record">\n<h2>${esc(s.entries)}</h2>\n<ol class="entries">\n${cards}\n</ol>\n</section>` : ""}
<nav class="pager">${prev}${next}</nav>`;
  return shell({
    lang, nav: "daily", title: `${s.dailyTitle} ${o.date} | ${s.title}`, body, page, tabQuery: `&amp;date=${o.date}`,
    // A date with no topic is an empty page: keep it out of the index and give it no canonical.
    noindex: !o.topic,
    canonical: o.topic ? `${page.origin}${BASE}/daily?lang=${lang}&date=${o.date}` : undefined,
  });
}

/** Every topic up to today, newest first. Each row opens that day's ranking. */
export function archive(lang: Lang, page: Page, o: { days: ArchiveDay[]; today: string }): string {
  const s = STR[lang];
  const rows = o.days
    .map((d) => {
      const isToday = d.date === o.today;
      const count = t(lang, d.entries === 1 ? "archiveCountOne" : "archiveCount", { n: d.entries });
      return `<li class="archive-item${isToday ? " is-today" : ""}"><a href="${BASE}/daily?lang=${lang}&amp;date=${d.date}">
  <span class="archive-meta"><span><time datetime="${d.date}">${d.date}</time>${isToday ? ` <span class="today-tag">${esc(s.todayTag)}</span>` : ""}</span><span class="archive-count">${esc(count)}</span></span>
  <span class="archive-topic">${esc(d.topic)}</span>
</a></li>`;
    })
    .join("\n");
  const body = `<section class="lead">
<p class="kicker">${esc(s.league)}</p>
<h1 class="week">${esc(s.archiveTitle)}</h1>
<p class="standing">${esc(s.archiveNote)}</p>
</section>
<div class="archive-body">
${rows ? `<ol class="archive-list">${rows}</ol>` : `<p class="empty">${esc(s.archiveEmpty)}</p>`}
<nav class="pager"><a href="${BASE}?lang=${lang}">${esc(s.navToday)}</a></nav>
</div>`;
  return shell({
    lang, nav: "archive", title: `${s.archiveTitle} | ${s.title}`, body, page,
    canonical: `${page.origin}${BASE}/archive?lang=${lang}`,
  });
}

export function weekly(
  lang: Lang,
  page: Page,
  o: { monday: string; sunday: string; open: boolean; isCurrent: boolean; winners: EntryView[]; leader: EntryView | null },
): string {
  const s = STR[lang];
  const champ = o.leader;
  const rows = o.winners
    .map(
      (e) => `<tr${e === champ ? ' class="first"' : ""}><td class="date">${e.date.slice(5)}</td>
<td><a href="${BASE}/c/${e.id}">${esc(e.body)}</a><p class="attribution">${attribution(lang, e)}</p></td><td class="num">${e.votes}</td></tr>`,
    )
    .join("\n");
  const nav = (date: string, label: string) =>
    `<a href="${BASE}/weekly?lang=${lang}&amp;week=${date}">${esc(label)}</a>`;
  const body = `<section class="lead">
<p class="kicker">${esc(s.weeklyTitle)}, ${esc(s.league)}</p>
<h1 class="week">${esc(t(lang, "weekOf", { from: o.monday, to: o.sunday })).replace(/[\d-]{10}/g, '<span class="nowrap">$&</span>')}</h1>
${o.open ? `<p class="standing">${esc(s.weekOpen)}</p>` : ""}
</section>
${
  champ
    ? `<article class="champion"><p class="champion-label">${esc(o.open ? s.weekLeader : s.weekChampion)}</p>
<blockquote>${esc(champ.body)}</blockquote>
<p class="attribution">${attribution(lang, champ)}</p>
<p class="champion-votes">${esc(votesText(lang, champ.votes))}, ${champ.date}. <a href="${BASE}/c/${champ.id}">${esc(s.permalink)}</a></p></article>
<h2 class="table-title">${esc(s.dayWinners)}</h2>
<table class="ranking"><thead><tr><th scope="col">${esc(s.date)}</th><th scope="col">${esc(s.entry)}</th><th class="num" scope="col">${esc(s.votesCol)}</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p class="empty">${esc(s.weekEmpty)}</p>`
}
<nav class="pager">${nav(addDays(o.monday, -7), s.prevWeek)}${o.isCurrent ? "" : nav(addDays(o.monday, 7), s.nextWeek)}</nav>`;
  return shell({
    lang, nav: "weekly", title: `${s.weeklyTitle} | ${s.title}`, body, page, tabQuery: `&amp;week=${o.monday}`,
    canonical: `${page.origin}${BASE}/weekly?lang=${lang}&week=${o.monday}`,
  });
}

export function submit(
  lang: Lang,
  page: Page,
  o: { token: string; topic: Topic; date: string; slot: number; moved: boolean; prompt: string },
): string {
  const s = STR[lang];
  const body = `<section class="lead">
<p class="kicker">${esc(s.submitTitle)}, ${esc(s.league)}</p>
${topicBlock(lang, o.topic, o.date)}
<p class="standing">${esc(t(lang, "submitSlot", { date: o.date, slot: slotLabel(o.date, o.slot) }))}</p>
${o.moved ? `<p class="notice">${esc(s.submitMoved)}</p>` : ""}
<button type="button" class="quiet" id="prompt-copy">${esc(s.submitCopy)}</button>
</section>
<form id="submit-form" class="submit" novalidate>
  <label for="f-body">${esc(s.submitPaste)}</label>
  <p class="hint" id="h-body">${esc(s.submitPasteHint)}</p>
  <textarea id="f-body" name="body" rows="8" required aria-describedby="h-body f-count"></textarea>
  <p class="count" id="f-count"></p>
  <label for="f-model">${esc(s.submitModel)}</label>
  <p class="hint" id="h-model">${esc(s.submitModelHint)}</p>
  <input id="f-model" name="model" maxlength="${MAX_MODEL}" required autocomplete="off" aria-describedby="h-model">
  <p class="form-error" id="f-error" role="alert"></p>
  <button type="submit" class="primary">${esc(s.submitButton)}</button>
</form>
<section id="submit-done" class="done" tabindex="-1" hidden>
  <h2>${esc(s.submitDone)}</h2><p id="done-note"></p>
  <p class="done-links"><a class="button" id="done-link" href="#">${esc(s.submitView)}</a> <a href="${BASE}?lang=${lang}">${esc(s.back)}</a></p>
</section>`;
  return shell({
    lang, title: `${s.submitTitle} | ${s.title}`, body, page, tabs: false, noindex: true,
    data: { submit: { token: o.token, date: o.date, prompt: o.prompt } },
  });
}

export function entry(lang: Lang, page: Page, o: { entry: EntryView; total: number; topic: Topic }): string {
  const s = STR[lang];
  const { entry: e, total, topic } = o;
  const url = `${page.origin}${BASE}/c/${e.id}`;
  const place = e.rank ? t(lang, "rankOf", { n: e.rank, total }) : s.notRanked;
  const won = e.rank === 1 && !e.open;
  // The report announces a win, so nobody else gets the button.
  const tell = e.rank === 1 && e.revealed;
  const label = (won ? s.champion : s.placed) + (e.open ? ` (${s.provisionalShort})` : "");
  const report = buildReport(lang, {
    rank: e.rank, total, votes: e.votes, topic: topic[lang], date: e.date, url, open: e.open,
  });
  const card = {
    brand: s.title,
    label,
    rank: e.rank ? t(lang, "rankN", { n: e.rank }) : s.notRanked,
    date: e.date,
    league: s.league,
    topic: topic[lang],
    body: e.body,
    model: e.model ?? s.withheld,
    badge: e.badge ? badgeText(lang, e.badge) : "",
    winner: won ? s.cardWinner : "",
    votes: t(lang, e.votes === 1 ? "cardVotesOne" : "cardVotes", { n: e.votes }),
    file: `deadpan-derby-${e.date}-${lang}-${e.id}.png`,
  };
  const body = `<div class="columns result" data-entry="${e.id}">
<section>
<p class="kicker">${esc(s.cardTitle)}, ${esc(s.league)}</p>
<h1 class="place">${esc(place)}</h1>
<p class="standing">${esc(label)}, ${e.date}</p>
<p class="result-topic">${esc(topic[lang])}</p>
<blockquote>${esc(e.body)}</blockquote>
<p class="attribution" data-attribution>${attribution(lang, e)}</p>
${actions(lang, e)}${reportButton(lang, e)}</div>
<div class="share">
  ${tell ? `<button type="button" class="primary" id="tell-ai">${esc(s.tellAi)}</button>\n  <p>${esc(s.tellAiHint)}</p>` : ""}
  <div class="share-row"><button type="button" id="card-download">${esc(s.cardDownload)}</button><button type="button" id="card-share">${esc(s.cardShare)}</button></div>
</div>
</section>
<canvas id="card" width="1080" height="1350" role="img" aria-label="${esc(`${place}. ${topic[lang]} ${e.body} ${card.model}. ${card.votes}.`)}"></canvas>
</div>`;
  return shell({
    lang, title: `${place} | ${s.title}`, description: topic[lang], body, page, tabs: false, data: { card, report, url },
    canonical: url,
  });
}

export const message = (lang: Lang, text: string) =>
  shell({
    lang,
    title: STR[lang].title,
    body: `<section class="lead"><h1 class="topic">${esc(text)}</h1><p><a href="${BASE}?lang=${lang}">${esc(STR[lang].back)}</a></p></section>`,
    tabs: false,
    noindex: true,
  });
