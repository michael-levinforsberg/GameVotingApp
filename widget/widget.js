// Kan vi spela i helgen? Shows which weekend day the vote has decided, or that there is no result yet.
const APP = "https://game-voting-app.f4hmqq9cmv.workers.dev/";
const API = APP + "api/votes";
const LOCALE = "sv-SE";
// Strength of a vote, as the slider in the app: 0% is no vote.
const STRENGTH = { lessLikely: 1, maybe: 2, probably: 3, certain: 4 };

const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const S = system({ ground: { light: "#045A7E", dark: "#003A54" }, well: { light: "#014867", dark: "#012A3E" }, ink: { light: "#FFFFFF", dark: "#FFFFFF" }, gray: { light: "#FFFFFFC7", dark: "#FFFFFFB8" }, accent: { light: "#FED48C", dark: "#FED48C" }, muted: { light: "#FFFFFFBF", dark: "#FFFFFF9E" } });
const ON_ACCENT = "#2B1D00";

// Same rules as the app: most votes wins, a tie goes to the higher sliders, at least 2 votes needed.
function tally(people) {
  const votes = day => people.filter(p => p && !p.unavailable && STRENGTH[p[day]]).map(p => STRENGTH[p[day]]);
  const fri = votes("friday"), sat = votes("saturday"), sum = a => a.reduce((x, y) => x + y, 0);
  const counts = { friday: fri.length, saturday: sat.length };
  const out = { counts, cannot: people.filter(p => p && p.unavailable).length };
  if (Math.max(fri.length, sat.length) < 2) return { ...out, result: "waiting" };
  if (fri.length !== sat.length) return { ...out, result: fri.length > sat.length ? "friday" : "saturday" };
  if (sum(fri) !== sum(sat)) return { ...out, result: sum(fri) > sum(sat) ? "friday" : "saturday" };
  return { ...out, result: "waiting" };
}

// This week's Friday and Saturday, as days.
function weekend(ctx) {
  const today = dayOf(ctx.now, ctx.timeZone), monday = today - (partsOf(today).weekday + 6) % 7;
  return { friday: monday + 4, saturday: monday + 5 };
}

const NAMES = { friday: "Fredag", saturday: "Lördag" };
const SHORT = { friday: "fre", saturday: "lör" };
const view = ctx => {
  const s = ctx.state, days = weekend(ctx), result = s.loaded ? s.result : "waiting";
  const decided = result === "friday" || result === "saturday";
  return { s, days, result, decided, date: decided ? sayDay(days[result], LOCALE, { day: "numeric", month: "long" }) : "" };
};
const votesWord = n => n + (n === 1 ? " röst" : " röster");

// A calendar tile: the weekday over its date. The decided day is lit.
// size: "tiny" (small: weekday over date), "tall" (medium: + check), "big" (+ vote count).
function tile(ctx, v, day, w, h, size, radius = 16) {
  const lit = v.result === day, ink = lit ? ON_ACCENT : S.gray, big = size === "big", tiny = size === "tiny";
  const n = String(partsOf(v.days[day]).n);
  return VStack({ align: "leading", spacing: big ? 4 : 0, width: w, height: h, padding: tiny ? 8 : 12, background: lit ? S.accent : S.well, cornerRadius: radius, label: (lit ? "Beslutat: " : "") + NAMES[day] + " " + n },
    S.t(big ? NAMES[day] : SHORT[day], 15, "semibold", { color: ink, ...LEFT }),
    S.t(n, big ? 48 : tiny ? 20 : 28, "bold", { color: lit ? ON_ACCENT : S.ink, ...LEFT }),
    tiny ? null : Spacer({ minLength: 0 }),
    big ? S.t(v.s.loaded ? votesWord(v.s.counts[day]) : "–", 15, "regular", { color: ink, monospacedDigit: true, ...LEFT }) : null,
    tiny ? null : Icon("check-circle", { font: 17, style: "fill", color: ON_ACCENT, hidden: !lit, frameAlign: "leading" }));
}

const heroValue = (v, font, wordsFont, o = {}) => v.decided
  ? S.t(NAMES[v.result], font, "bold", { accentable: true, contentTransition: "numericText", ...LEFT, ...o })
  : S.t("Inget resultat än", wordsFont, "bold", { accentable: true, lineLimit: 2, ...LEFT, ...o });
const subLine = (v, font) => S.second(v.decided ? v.date : "Minst 2 röster avgör", font, LEFT);
const label = () => S.second("Vi spelar på", 15, LEFT);
const header = () => HStack({ height: 32, maxWidth: "infinity" }, label(), S.round("arrow-clockwise", "Uppdatera", "refresh", {}, { frameAlign: "trailing" }));
const openApp = () => Link(APP, HStack({ spacing: 6, height: 40, maxWidth: "infinity", background: S.ink, cornerRadius: 20 },
  Icon("arrow-square-out", { font: 17, weight: "semibold", color: S.ground }), S.t("Öppna röstningen", 15, "semibold", { color: S.ground })));

widget = {
  layout: 2,
  initialState: { loaded: false, result: "waiting", counts: { friday: 0, saturday: 0 }, cannot: 0, week: "" },
  refreshMinutes: 30,
  async load(ctx) {
    const r = await fetch(API);
    if (!r.ok) throw new Error("HTTP " + r.status + " for votes: " + (await r.text()).slice(0, 200));
    const data = await r.json();
    if (!data || !Array.isArray(data.people)) throw new Error("votes: unexpected reply");
    Object.assign(ctx.state, tally(data.people), { loaded: true, week: String(data.weekId ?? "") });
  },
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
  },
  leftOut: { small: ["refresh"] },
  render(ctx) {
    const v = view(ctx), f = ctx.family, W = ctx.width, H = ctx.height;
    const root = { ...S.root, design: "rounded", align: "leading", spacing: 0 };
    if (f === "small") return VStack(root,
      tile(ctx, v, v.decided ? v.result : nextDay(ctx), 60, 60, "tiny", "concentric"),
      Spacer({ minLength: 0 }),
      label(),
      ZStack({ align: "bottomLeading", height: 44, ...LEFT }, heroValue(v, 28, 17)));
    if (f === "medium") return HStack({ ...root, spacing: 8 },
      tile(ctx, v, "friday", 64, 122, "tall", "concentric"),
      tile(ctx, v, "saturday", 64, 122, "tall"),
      VStack({ align: "leading", spacing: 0, padding: { leading: 8 }, ...FULL },
        header(),
        ZStack({ align: "leading", height: 52, ...LEFT }, heroValue(v, 34, 20)),
        Spacer({ minLength: 0 }),
        subLine(v, 15)));
    const tiles = (h, w, corner = 16) => HStack({ spacing: 8, maxWidth: "infinity" }, tile(ctx, v, "friday", w, h, "big", corner), tile(ctx, v, "saturday", w, h, "big"));
    const top = () => VStack({ align: "leading", spacing: 0, ...LEFT }, header(), ZStack({ align: "leading", height: 41, ...LEFT }, heroValue(v, 34, 28)), subLine(v, 15));
    const rules = () => VStack({ align: "leading", spacing: 6, ...LEFT },
      S.t("Så avgörs det", 17, "semibold", LEFT),
      S.second("Dagen med flest röster vinner. Vid lika antal avgör hur säkra alla är. Minst 2 röster behövs.", 15, { lineLimit: 4, ...LEFT }),
      S.second(v.s.loaded ? (v.s.cannot === 1 ? "1 kan inte spela i helgen" : v.s.cannot + " kan inte spela i helgen") : "–", 15, { monospacedDigit: true, padding: { top: 6 }, ...LEFT }));
    const halfW = (W - 48) / 2;
    if (f === "large") return VStack(root, top(), Spacer({ minLength: 16 }), tiles(H - 40 - 91 - 16 - 16 - 40, halfW), Spacer({ minLength: 16 }), openApp());
    if (f === "extraLarge") return VStack(root, top(), Spacer({ minLength: 16 }), tiles(163, halfW), Spacer({ minLength: 16 }), rules(), Spacer({ minLength: 16 }), openApp());
    // extraWide (iPad): the 2 tiles at the left, hero, rules and the app at the right.
    const col = (W - 40 - 32) / 2;
    return HStack({ ...root, spacing: 32 },
      tiles(H - 40, (col - 8) / 2, "concentric"),
      VStack({ align: "leading", spacing: 0, width: col, maxHeight: "infinity" }, top(), Spacer({ minLength: 16 }), rules(), Spacer({ minLength: 16 }), openApp()));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const v = view(ctx); return VStack({ spacing: 0 },
      Text(v.decided ? SHORT[v.result] : "helg", { font: 13, color: "secondary", lineLimit: 1 }),
      Text(v.decided ? String(partsOf(v.days[v.result]).n) : "–", { font: 20, weight: "bold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const v = view(ctx); return VStack({ align: "leading", spacing: 0, ...LEFT },
      Text("Vi spelar på", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(v.decided ? NAMES[v.result] : "Inget resultat än", { font: 15, lineLimit: 1, minScale: 0.6 }),
      Text(v.decided ? v.date : "Minst 2 röster avgör", { font: 15, color: "secondary", lineLimit: 1, minScale: 0.6 })); },
    inline: ctx => { const v = view(ctx); return Text(v.decided ? "Spel: " + NAMES[v.result].toLowerCase() + " " + partsOf(v.days[v.result]).n : "Spel: inget resultat än"); },
  },
};

// Small shows the next weekend day as an unlit tile while nothing is decided.
function nextDay(ctx) {
  const today = dayOf(ctx.now, ctx.timeZone), d = weekend(ctx);
  return today > d.friday ? "saturday" : "friday";
}
