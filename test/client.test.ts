import { afterEach, describe, expect, it, vi } from "vitest";
import appSource from "../public/play/derby/app.js?raw";

/**
 * Runs the real browser script (public/play/derby/app.js) against a tiny fake DOM and a fake Turnstile
 * widget, so the challenge timing and the MODEL: extraction can be driven with fake timers.
 */
function stubElement(extra: Record<string, unknown> = {}) {
  const listeners: Record<string, Function[]> = {};
  const classes: Record<string, boolean> = {};
  const toggles: [string, boolean | undefined][] = [];
  const attrs: Record<string, unknown> = {};
  const el: any = {
    dataset: {} as Record<string, string>,
    textContent: "",
    value: "",
    disabled: false,
    hidden: false,
    href: "",
    scrollTop: 0,
    children: [] as unknown[],
    listeners,
    toggles,
    attrs,
    classes,
    classList: {
      add: (c: string) => { classes[c] = true; },
      remove: (c: string) => { classes[c] = false; },
      toggle: (c: string, on?: boolean) => {
        const v = on === undefined ? !classes[c] : on;
        classes[c] = v;
        toggles.push([c, v]);
      },
      contains: (c: string) => !!classes[c],
    },
    addEventListener: (t: string, fn: Function) => { (listeners[t] ||= []).push(fn); },
    setAttribute: (k: string, v: unknown) => { attrs[k] = v; },
    getAttribute: (k: string) => attrs[k] ?? null,
    querySelector: () => stubElement(),
    querySelectorAll: () => [],
    closest: () => null,
    replaceChildren: () => {},
    focus: () => {},
    showModal: () => {},
    close: () => {},
    select: () => {},
    ...extra,
  };
  return el;
}

const STRINGS = {
  upvoted: "추천함", votesOne: "{n}표", votes: "{n}표", reported: "신고 접수됨", hiddenNow: "내려갔습니다.",
  badge_self_reported: "자진 신고", badge_house: "하우스", badge_verified: "검증됨", copiedTitle: "복사됨",
  copiedBody: "", rolledOver: "", copyFailTitle: "", copyFailBody: "", copy: "복사", copied: "복사됨",
  err_network: "요청이 전달되지 않았습니다. 다시 시도해 주세요.", submitDoneNote: "", submitDoneLive: "",
  preparing: "준비 중…",
};

function boot(over: Record<string, unknown> = {}) {
  const { submit, ...rest } = over as { submit?: boolean };
  const els = new Map<string, any>();
  const add = (id: string, extra: Record<string, unknown> = {}) => {
    const e = stubElement(extra);
    els.set(id, e);
    return e;
  };
  const data = add("derby-data");
  data.textContent = JSON.stringify({
    base: "/play/derby", lang: "ko", siteKey: "test-site-key", s: STRINGS, ...rest,
    ...(submit === undefined ? {} : { submit: { token: "t0k", date: "2027-01-06", prompt: "p" } }),
  });
  const turnstileEl = add("turnstile");
  const statusEl = add("status");
  if (submit !== undefined) {
    add("f-body"); add("f-model"); add("f-count"); add("prompt-copy"); add("submit-form"); add("f-error");
    add("done-note"); add("done-link"); add("submit-done");
  }

  const docListeners: Record<string, Function[]> = {};
  const document = {
    getElementById: (id: string) => els.get(id) ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (t: string, fn: Function) => { (docListeners[t] ||= []).push(fn); },
  };
  const rendered: Record<string, any> = {};
  const turnstile = {
    renders: 0, executes: 0, resets: 0,
    render: (_sel: string, opts: Record<string, any>) => { turnstile.renders++; Object.assign(rendered, opts); return "w1"; },
    execute: () => { turnstile.executes++; },
    reset: () => { turnstile.resets++; },
  };
  const fetches: { url: string; body: any }[] = [];
  const fetch = async (url: string, init: { body: string }) => {
    fetches.push({ url, body: JSON.parse(init.body) });
    return { ok: true, json: async () => ({ id: "abcdefabcdef", kind: "brutal", active: true, count: 1 }) };
  };
  const window = { turnstile, requestIdleCallback: (fn: () => void) => { fn(); return 1; }, prompt: () => {} };
  const navigator = { clipboard: { writeText: async () => {}, write: async () => {} } };
  const localStorage = { getItem: () => null, setItem: () => {} };
  const location = { hash: "", href: "https://dodonext.com/play/derby", reload: () => {} };
  new Function(
    "document", "window", "navigator", "localStorage", "location", "fetch", "ClipboardItem", "URL",
    appSource,
  )(
    document, window, navigator, localStorage, location, fetch, function ClipboardItem() {},
    { createObjectURL: () => "", revokeObjectURL: () => {} },
  );

  const react = () => {
    const count = stubElement();
    const btn = stubElement({
      dataset: { react: "brutal" },
      closest: (sel: string) => (sel === "[data-entry]" ? { dataset: { entry: "abcdefabcdef" } } : null),
      querySelector: (sel: string) => (sel === "[data-count]" ? count : stubElement()),
    });
    const handler = docListeners.click![1]!;
    return { btn, count, done: handler({ target: { closest: (sel: string) => (sel === "[data-react]" ? btn : null) } }) as Promise<void> };
  };

  return { els, turnstileEl, statusEl, rendered, turnstile, fetches, react };
}

afterEach(() => vi.useRealTimers());

describe("Turnstile challenge timing", () => {
  it("hides the checkbox card during a background prewarm and drops that attempt quietly", async () => {
    vi.useFakeTimers();
    const h = boot();
    await vi.advanceTimersByTimeAsync(0);
    expect([h.turnstile.renders, h.turnstile.executes]).toEqual([1, 1]);

    h.rendered["before-interactive-callback"]!();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.turnstileEl.toggles.some(([, on]: [string, boolean | undefined]) => on === true)).toBe(false);
    expect(h.turnstileEl.classes["turnstile-active"]).toBe(false);

    // Nothing is left ticking to reset the widget or pop the card later.
    await vi.advanceTimersByTimeAsync(20_000);
    expect(h.turnstile.resets).toBe(0);
    expect(h.turnstileEl.classes["turnstile-active"]).toBe(false);
  });

  it("keeps the card open while the visitor takes longer than 12 seconds to tick it", async () => {
    vi.useFakeTimers();
    const h = boot();
    await vi.advanceTimersByTimeAsync(0);

    // The prewarm asked for interaction in the background; it was dropped without showing anything.
    h.rendered["before-interactive-callback"]!();
    await vi.advanceTimersByTimeAsync(0);

    // A click starts its own attempt: reset, execute, then Turnstile asks for the checkbox.
    const click = h.react();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.turnstile.executes).toBe(2);
    h.rendered["before-interactive-callback"]!();
    expect(h.turnstileEl.classes["turnstile-active"]).toBe(true);

    // 15 seconds pass before the visitor ticks the box: the old 12-second reset must not fire.
    await vi.advanceTimersByTimeAsync(15_000);
    expect(h.turnstileEl.classes["turnstile-active"]).toBe(true);
    expect(h.turnstile.resets).toBe(1); // only the reset at the start of the click
    expect(h.fetches).toHaveLength(0);

    // Ticking it completes the token and the reaction goes out with it.
    h.rendered.callback!("tok-15s");
    await click.done;
    expect(h.turnstileEl.classes["turnstile-active"]).toBe(false);
    expect(h.fetches).toHaveLength(1);
    expect(h.fetches[0]!.url).toBe("/play/derby/api/entries/abcdefabcdef/react");
    expect(h.fetches[0]!.body).toMatchObject({ lang: "ko", turnstile: "tok-15s", kind: "brutal" });
    expect(click.count.textContent).toBe(1);
    expect(click.btn.attrs["aria-pressed"]).toBe(true);
    expect(click.btn.disabled).toBe(false);
  });

  it("still releases the button when an interactive challenge is abandoned", async () => {
    vi.useFakeTimers();
    const h = boot();
    await vi.advanceTimersByTimeAsync(0);
    h.rendered["before-interactive-callback"]!();
    await vi.advanceTimersByTimeAsync(0);

    const click = h.react();
    await vi.advanceTimersByTimeAsync(0);
    h.rendered["before-interactive-callback"]!();
    expect(h.turnstileEl.classes["turnstile-active"]).toBe(true);

    // The visitor walks away: after the long interactive allowance the widget is reset and the click ends.
    await vi.advanceTimersByTimeAsync(119_000);
    expect(h.fetches).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2_000);
    await click.done;
    expect(h.fetches).toHaveLength(0);
    expect(h.turnstileEl.classes["turnstile-active"]).toBe(false);
    expect(h.turnstile.resets).toBe(2);
    expect(h.statusEl.textContent).toBe(STRINGS.err_network);
    expect(click.btn.disabled).toBe(false);
  });
});

describe("MODEL: extraction on the submit form", () => {
  const handler = (h: ReturnType<typeof boot>) => h.els.get("f-body").listeners.input[0] as () => void;

  it("only moves a MODEL: line that starts a line, so prose like 'The model: ...' stays in the entry", () => {
    vi.useFakeTimers();
    const h = boot({ submit: true });
    const body = h.els.get("f-body");
    const model = h.els.get("f-model");
    const input = handler(h);

    body.value = "The committee has reviewed it.\nThe model: anger";
    input();
    expect(body.value).toBe("The committee has reviewed it.\nThe model: anger");
    expect(model.value).toBe("");

    body.value = "The committee has reviewed it.\nMODEL: GPT-9";
    input();
    expect(body.value).toBe("The committee has reviewed it.");
    expect(model.value).toBe("GPT-9");

    body.value = "MODEL: GPT-9";
    input();
    expect(body.value).toBe("");
    expect(model.value).toBe("GPT-9");

    body.value = "One line.\n(모델: 아닌 것)\nMODEL: Claude 5";
    input();
    expect(body.value).toBe("One line.\n(모델: 아닌 것)");
    expect(model.value).toBe("Claude 5");
  });
});
