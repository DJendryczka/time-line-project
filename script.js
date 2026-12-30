/* =========================================================
   Biblijna oś czasu — renderowanie z data/events.json
   Języki: data/i18n.json (PL, EN, SV, DE, ES)
   Lata: ujemne = p.n.e., dodatnie = n.e., null = czas nieokreślony
   ========================================================= */

const EVENTS_URL = "data/events.json";
const I18N_URL = "data/i18n.json";
const LIFESPANS_URL = "data/lifespans.json";
const DEFAULT_LANG = "pl";
const STORAGE_KEY = "timeline-lang";
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  lang: DEFAULT_LANG,
  i18n: null,
  data: null,
  observers: [],
  scenes: [],
};

/* ---------- Tłumaczenia ---------- */

// Wybiera tekst w bieżącym języku z obiektu { pl, en, … }; zapas: polski
function tr(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  return value[state.lang] ?? value[DEFAULT_LANG] ?? "";
}

const ui = (key) => tr(state.i18n?.ui?.[key]);

function detectLanguage(supported) {
  const fromUrl = new URLSearchParams(location.search).get("lang");
  if (fromUrl && supported.includes(fromUrl)) return fromUrl;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && supported.includes(saved)) return saved;
  } catch { /* localStorage niedostępny */ }

  const browser = (navigator.language || "").slice(0, 2).toLowerCase();
  return supported.includes(browser) ? browser : DEFAULT_LANG;
}

/* ---------- Lata ---------- */

// Rachuba astronomiczna (1 p.n.e. = 0), żeby różnice lat były poprawne
const toAstro = (year) => (year < 0 ? year + 1 : year);
const yearsBetween = (a, b) => Math.abs(toAstro(b) - toAstro(a));
const isDated = (year) => typeof year === "number";

// qualifier: "approx" (ok.), "before" (przed), "after" (po)
function formatYear(year, qualifier = null) {
  if (!isDated(year)) return ui("undated");
  const y = state.i18n.years;
  const suffix = tr(year < 0 ? y.bce : y.ce);
  const prefix = qualifier && y[qualifier] ? `${tr(y[qualifier])} ` : "";
  return `${prefix}${Math.abs(year)} ${suffix}`;
}

// Data wydarzenia: pojedynczy rok, rok z kwalifikatorem albo zakres lat
function formatEventDate(event) {
  if (event.yearRange) return formatRange(...event.yearRange);
  if (!isDated(event.year) && event.dateLabel) return tr(event.dateLabel); // np. „W przyszłości”
  return formatYear(event.year, event.qualifier ?? (event.approx ? "approx" : null));
}

/* Licznik lat od stworzenia Adama (Adam = rok 0, 4026 p.n.e.) */
const ADAM_YEAR = -4026;
const sinceAdam = (year) => toAstro(year) - toAstro(ADAM_YEAR);

function formatAdamYears(event) {
  const t = state.i18n.adamYears;
  if (!t) return "";
  if (event.yearRange) {
    const [a, b] = event.yearRange.map(sinceAdam);
    return a < 0 ? "" : tr(t.range).replace("{a}", a).replace("{b}", b);
  }
  if (!isDated(event.year) || sinceAdam(event.year) < 0) return "";
  const kind = event.qualifier ?? (event.approx ? "approx" : "year");
  return tr(t[kind] ?? t.year).replace("{n}", sinceAdam(event.year));
}

// Rok używany do odstępów na osi (dla zakresu — jego koniec)
const eventYear = (event) => (isDated(event.year) ? event.year : event.yearRange?.[1] ?? null);

function formatRange(start, end) {
  if (!isDated(start) || !isDated(end)) return ui("undated");
  const y = state.i18n.years;
  if (start < 0 && end < 0) return `${Math.abs(start)}–${Math.abs(end)} ${tr(y.bce)}`;
  return `${formatYear(start)} – ${formatYear(end)}`;
}

// „1656 lat”, „22 lata”, „1 year”… — reguły odmiany z Intl.PluralRules
function formatDuration(n) {
  const forms = state.i18n.years.plural[state.lang] ?? state.i18n.years.plural[DEFAULT_LANG];
  const category = new Intl.PluralRules(state.lang).select(n);
  return `${n} ${forms[category] ?? forms.other}`;
}

// „gen 1:3-5” → „Rdz 1:3–5” (skrót księgi w bieżącym języku)
function formatRef(ref) {
  const match = ref.match(/^(\S+)\s+(.+)$/);
  if (!match) return ref;
  const [, code, verses] = match;
  const book = state.i18n.books[code];
  return `${book ? tr(book) : code} ${verses.replace(/-/g, "–")}`;
}

// Odstęp między wydarzeniami rośnie z liczbą lat (pierwiastek, żeby nie przesadzić)
function gapForYears(years) {
  const rem = 1.5 + Math.sqrt(years) * 0.45;
  return `${Math.min(rem, 12).toFixed(2)}rem`;
}

/* ---------- Tworzenie elementów ---------- */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function renderEvent(event, prev) {
  const dated = isDated(eventYear(event));
  const classes = ["event", "reveal"];
  if (!dated) classes.push("event--undated");
  if (event.widget) classes.push("event--wide");
  const li = el("li", classes.join(" "));
  if (isDated(event.year)) li.dataset.year = event.year; // punkt odniesienia dla licznika roku

  if (prev && dated && isDated(eventYear(prev))) {
    li.style.setProperty("--gap", gapForYears(yearsBetween(eventYear(prev), eventYear(event))));
  }

  const card = event.widget === "today" ? buildTodayCard(event) : buildCard(event, "event__card");
  if (event.widget === "population" && window.PopulationWidget) {
    card.append(window.PopulationWidget.create(event, { ui, tr, lang: state.lang, formatYear, formatDuration, i18n: state.i18n }));
  }
  li.append(card);
  return li;
}

/* ---------- Karta „Dzisiaj” ----------
   Dzisiejsza data z urządzenia czytelnika i liczba dni od stworzenia Adama.
   Dzień stworzenia nie jest znany: przyjęto 1 października 4026 p.n.e. */
const DAY_MS = 86400000;
const ADAM_DAY = { month: 9, day: 1 }; // miesiące w JS liczą się od 0: 9 = październik

function daysSinceAdam(now = new Date()) {
  // Północ UTC po obu stronach, żeby zmiana czasu nie przesuwała wyniku
  const start = new Date(Date.UTC(2000, ADAM_DAY.month, ADAM_DAY.day));
  start.setUTCFullYear(toAstro(ADAM_YEAR));
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - start) / DAY_MS);
}

function buildTodayCard(event) {
  const card = el("article", "event__card today");
  card.append(
    el("p", "event__year", ui("todayLabel")),
    el("h3", "event__title", tr(event.title)),
    el("p", "today__date"),
    el("p", "event__am today__am"),
    el("p", "today__days"),
    el("p", "today__label"),
    el("p", "today__note", ui("todayNote"))
  );
  fillToday(card);
  return card;
}

function fillToday(card) {
  const now = new Date();
  const days = daysSinceAdam(now);
  const forms = ui("todayDays");
  card.dataset.day = now.toDateString();
  card.querySelector(".today__date").textContent = new Intl.DateTimeFormat(state.lang, {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(now);
  card.querySelector(".today__am").textContent = formatAdamYears({ year: now.getFullYear() });
  card.querySelector(".today__days").textContent = new Intl.NumberFormat(state.lang).format(days);
  card.querySelector(".today__label").textContent = forms[new Intl.PluralRules(state.lang).select(days)] ?? forms.other;
}

// Strona otwarta przez północ: sama przechodzi na nowy dzień
setInterval(() => {
  const card = document.querySelector(".today");
  if (card && card.dataset.day !== new Date().toDateString()) fillToday(card);
}, 60000);

// "today" w danych (rok wydarzenia, koniec epoki) → bieżący rok
function resolveToday(data) {
  const year = new Date().getFullYear();
  data.eras.forEach((era) => {
    if (era.end === "today") era.end = year;
    (era.events ?? []).forEach((event) => { if (event.year === "today") event.year = year; });
  });
  return data;
}

// Karta wydarzenia: rok, tytuł, opis, wersety
function buildCard(event, className) {
  const card = el("article", className);
  const dated = isDated(event.year);
  const year = el(dated ? "time" : "p", "event__year", formatEventDate(event));
  if (dated) year.dateTime = String(event.year);

  card.append(year);
  const adam = formatAdamYears(event);
  if (adam) card.append(el("p", "event__am", adam));
  card.append(el("h3", "event__title", tr(event.title)));

  const desc = tr(event.description);
  if (desc) card.append(el("p", "event__desc", desc));
  appendRefs(card, event.refs);
  if (event.prophecies?.length) card.append(buildProphecies(event));
  if (event.thread) card.append(buildThreadBox(event.thread));
  return card;
}

/* ---------- Spełnione proroctwa ----------
   Rozwijana lista: werset, kiedy go zapisano i ile lat wcześniej, oraz co zapowiadał. */
function buildProphecies(event) {
  const details = el("details", "prophecy");
  details.append(el("summary", "prophecy__summary", ui("prophecyBtn").replace("{n}", event.prophecies.length)));
  const list = el("ul", "prophecy__list");
  const target = eventYear(event);

  event.prophecies.forEach((p) => {
    const li = el("li", "prophecy__item");
    const w = p.written ?? {};
    const head = el("p", "prophecy__head");
    head.append(el("strong", "prophecy__ref", formatRef(p.ref)));

    if (isDated(w.year) && isDated(target)) {
      const years = yearsBetween(w.year, target);
      const prefix = w.qualifier === "before" ? `${ui("prophecyMore")} `
        : w.qualifier ? `${tr(state.i18n.years.approx)} ` : "";
      const when = ui("prophecyWritten").replace("{date}", formatYear(w.year, w.qualifier));
      const earlier = ui("prophecyEarlier").replace("{n}", prefix + formatDuration(years));
      head.append(el("span", "prophecy__when", ` · ${when} · ${earlier}`));
    }
    li.append(head, el("p", "prophecy__text", tr(p.text)));
    list.append(li);
  });

  details.append(list);
  return details;
}

/* ---------- Nitka proroctwa (np. Rdz 3:15) ----------
   Ramka w karcie: numer kroku, wyjaśnienie i przyciski do poprzedniego/następnego kroku.
   Numeracja i przyciski są uzupełniane w addThreadNav, gdy znana jest liczba kroków. */
function buildThreadBox(thread) {
  const box = el("aside", "thread");
  box.dataset.thread = thread.id;
  box.dataset.step = thread.step;
  box.append(el("p", "thread__label"), el("p", "thread__note", tr(thread.note)));
  appendRefs(box, thread.refs);
  box.append(el("div", "thread__nav"));
  return box;
}

function addThreadNav(container) {
  const groups = new Map();
  container.querySelectorAll(".thread").forEach((box) => {
    const id = box.dataset.thread;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(box);
  });

  groups.forEach((boxes) => {
    boxes.sort((a, b) => a.dataset.step - b.dataset.step);
    boxes.forEach((box, i) => {
      box.querySelector(".thread__label").textContent = ui("threadLabel")
        .replace("{n}", i + 1)
        .replace("{total}", boxes.length);
      const nav = box.querySelector(".thread__nav");
      const link = (target, key, cls) => {
        const btn = el("button", `thread__btn ${cls}`, ui(key));
        btn.type = "button";
        btn.addEventListener("click", () => scrollToStop(target.closest(".event") ?? target));
        nav.append(btn);
      };
      if (boxes[i - 1]) link(boxes[i - 1], "threadPrev", "thread__btn--prev");
      if (boxes[i + 1]) link(boxes[i + 1], "threadNext", "thread__btn--next");
    });
  });
}

function appendRefs(card, refsData) {
  if (!refsData?.length) return;
  const refs = el("ul", "event__refs");
  refs.setAttribute("aria-label", ui("versesLabel"));
  refsData.forEach((ref) => refs.append(el("li", null, formatRef(ref))));
  card.append(refs);
}

/* ---------- Scena kosmosu (animacja sterowana przewijaniem) ----------
   Kolejne wydarzenia z "scene": "cosmos" tworzą jeden blok: przyklejone płótno
   w tle i karty przewijane nad nim. Każda karta = jeden etap animacji. */

// Legenda kolorów cząstek pod opisem etapu
function buildLegend(items) {
  const list = el("ul", "cosmos__legend");
  items.forEach((item) => {
    const li = el("li");
    item.color.forEach((color) => {
      const dot = el("span", "cosmos__dot");
      dot.style.background = color;
      li.append(dot);
    });
    li.append(el("span", null, tr(item.label)));
    list.append(li);
  });
  return list;
}

function renderCosmos(events, era) {
  const steps = [];
  events.forEach((event) => {
    steps.push({ state: event.sceneState, image: event.image, card: buildCard(event, "cosmos__card event--undated") });
    (event.stages ?? []).forEach((stage) => {
      const card = el("article", "cosmos__card cosmos__card--stage");
      if (stage.when) {
        const when = el("p", "cosmos__when", tr(stage.when));
        when.prepend(el("span", "cosmos__when-src", ui("whenScience")));
        card.append(when);
      }
      card.append(el("h3", "event__title", tr(stage.title)), el("p", "event__desc", tr(stage.text)));
      if (stage.legend) card.append(buildLegend(stage.legend));
      appendRefs(card, stage.refs);
      steps.push({ state: stage.state, card });
    });
  });

  const li = el("li", "cosmos-item");
  const root = el("div", "cosmos");
  root.dataset.states = steps.map((s) => s.state).join(",");

  const stage = el("div", "cosmos__stage");
  const canvas = el("canvas", "cosmos__canvas");
  canvas.setAttribute("aria-hidden", "true");
  stage.append(canvas, el("p", "cosmos__note", ui("sceneNote")));
  root.append(stage);

  steps.forEach(({ card, image }) => {
    const step = el("div", "cosmos__step");
    if (image) step.dataset.image = image; // obraz zamiast animacji (cosmos.js)
    step.append(card);
    root.append(step);
  });

  // Zakończenie sceny: ostatni obraz rozmywa się i przechodzi w tło następnej epoki
  const last = events[events.length - 1];
  if (last?.outroBackdrop) {
    const outro = el("div", "cosmos__step cosmos__step--outro");
    outro.dataset.image = last.image ?? "";
    outro.dataset.outro = "true";
    outro.dataset.theme = "";
    outro.dataset.color = era.color;
    outro.dataset.accent = era.accent;
    outro.dataset.backdrop = last.outroBackdrop;
    root.dataset.states += `,${steps[steps.length - 1].state}`;
    root.append(outro);
  }

  li.append(root);
  return li;
}

function renderEra(era) {
  const section = el("section", "era");
  section.id = era.id;
  section.dataset.theme = "";
  section.dataset.color = era.color;
  section.dataset.accent = era.accent;
  if (era.backdrop) section.dataset.backdrop = era.backdrop;
  section.setAttribute("aria-labelledby", `${era.id}-title`);

  const header = el("header", "era__header reveal");
  if (isDated(era.start)) header.dataset.year = era.start;
  const title = el("h2", "era__title", tr(era.title));
  title.id = `${era.id}-title`;

  header.append(el("p", "era__range", era.rangeLabel ? tr(era.rangeLabel) : formatRange(era.start, era.end)));
  const eraAdam = isDated(era.start) && isDated(era.end) ? formatAdamYears({ yearRange: [era.start, era.end] }) : "";
  if (eraAdam) header.append(el("p", "era__am", eraAdam));
  header.append(title);
  if (era.subtitle) header.append(el("p", "era__subtitle", tr(era.subtitle)));
  if (era.summary) header.append(el("p", "era__summary", tr(era.summary)));
  if (isDated(era.start) && isDated(era.end)) {
    const years = yearsBetween(era.start, era.end);
    // Przybliżona granica epoki → zaokrąglenie do dziesiątek i „ok.”
    header.append(el("span", "era__duration", era.approxDuration
      ? `${tr(state.i18n.years.approx)} ${formatDuration(Math.round(years / 10) * 10)}`
      : formatDuration(years)));
  }

  // Kolejność jak w pliku danych (wydarzeń bez dat nie da się sortować)
  const list = el("ol", "era__events");
  const events = era.events ?? [];
  for (let i = 0; i < events.length; i++) {
    const scene = events[i].scene;
    if (scene && window.Cosmos) {
      // Zbierz wszystkie kolejne wydarzenia tej samej sceny
      const group = [];
      while (i < events.length && events[i].scene === scene) group.push(events[i++]);
      i--;
      list.append(renderCosmos(group, era));
    } else {
      list.append(renderEvent(events[i], events[i - 1]));
    }
  }

  section.append(header, list);
  return section;
}

function renderTimeline(container) {
  const fragment = document.createDocumentFragment();
  state.data.eras.forEach((era) => fragment.append(renderEra(era)));
  container.replaceChildren(fragment);
}

/* ---------- Teksty statyczne i przełącznik języka ---------- */

function applyStaticTexts() {
  document.documentElement.lang = state.lang;
  document.title = ui("docTitle");
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = ui(node.dataset.i18n);
  });
}

function renderLanguageSwitch() {
  const nav = document.getElementById("lang-switch");
  if (!nav) return;
  nav.setAttribute("aria-label", ui("languageLabel"));
  nav.replaceChildren(
    ...Object.entries(state.i18n.languages).map(([code, name]) => {
      const btn = el("button", "lang-switch__btn", code.toUpperCase());
      btn.type = "button";
      btn.lang = code;
      btn.title = name;
      btn.setAttribute("aria-pressed", String(code === state.lang));
      btn.addEventListener("click", () => setLanguage(code));
      return btn;
    })
  );
}

function setLanguage(lang) {
  if (lang === state.lang) return;
  state.lang = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignoruj */ }

  const url = new URL(location.href);
  url.searchParams.set("lang", lang);
  history.replaceState(null, "", url);

  // Zachowaj pozycję względem epoki widocznej na środku ekranu
  const anchor = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest(".era");
  const offset = anchor ? anchor.getBoundingClientRect().top : null;

  applyStaticTexts();
  renderLanguageSwitch();
  mountTimeline({ animate: false });

  if (anchor && offset != null) {
    const again = document.getElementById(anchor.id);
    if (again) window.scrollBy(0, again.getBoundingClientRect().top - offset);
  }
}

/* ---------- Strzałka „dalej” ----------
   Przystanki: nagłówki epok, wydarzenia i kroki sceny kosmosu (w kolejności na stronie).
   Strzałka pod tekstem przewija do następnego przystanku. */

const ARROW_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m0 0-6-6m6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function addNextButtons(container) {
  const stops = [...container.querySelectorAll(".era__header, .event, .cosmos__step:not(.cosmos__step--outro)")];
  stops.forEach((stop, i) => {
    const next = stops[i + 1];
    if (!next) return;
    const target = stop.querySelector(".event__card, .cosmos__card") ?? stop;
    const btn = el("button", "next-btn");
    btn.type = "button";
    btn.setAttribute("aria-label", ui("next"));
    btn.title = ui("next");
    btn.innerHTML = ARROW_SVG;
    btn.addEventListener("click", () => scrollToStop(next));
    target.append(btn);
  });
}

function scrollToStop(stop) {
  const rect = stop.getBoundingClientRect();
  // Krok sceny ma wysokość ekranu: jego góra przy górze ekranu = etap animacji w całości.
  // Pozostałe przystanki lądują na środku ekranu.
  const target = stop.classList.contains("cosmos__step")
    ? window.scrollY + rect.top
    : window.scrollY + rect.top + rect.height / 2 - window.innerHeight / 2;
  smoothScrollTo(target);
}

/* Własne płynne przewijanie (wbudowane w przeglądarkę jest za szybkie i nie da się go zwolnić).
   Czas zależy od odległości; kółko myszy, dotyk lub klawisz przerywają ruch. */
const SCROLL_MIN_MS = 1600;
const SCROLL_MAX_MS = 3500;
let scrollAnim = null;

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function smoothScrollTo(top) {
  const maxTop = document.documentElement.scrollHeight - window.innerHeight;
  const to = Math.max(0, Math.min(top, maxTop));
  const from = window.scrollY;
  const distance = to - from;

  if (prefersReducedMotion || Math.abs(distance) < 2) {
    window.scrollTo({ top: to, behavior: "instant" });
    return;
  }

  cancelSmoothScroll();
  const duration = Math.min(SCROLL_MAX_MS, Math.max(SCROLL_MIN_MS, 800 + Math.abs(distance) * 1.3));
  const start = performance.now();

  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    window.scrollTo({ top: from + distance * easeInOutCubic(t), behavior: "instant" });
    scrollAnim = t < 1 ? requestAnimationFrame(frame) : null;
  }
  scrollAnim = requestAnimationFrame(frame);
}

function cancelSmoothScroll() {
  if (scrollAnim) cancelAnimationFrame(scrollAnim);
  scrollAnim = null;
}

["wheel", "touchstart", "keydown"].forEach((type) =>
  window.addEventListener(type, cancelSmoothScroll, { passive: true })
);

/* ---------- Kolory tła per epoka ---------- */

function setTheme({ color, accent, backdrop }) {
  const root = document.documentElement.style;
  if (color) root.setProperty("--page-bg", color);
  if (accent) root.setProperty("--accent", accent);

  // Rozmyte tło epoki (np. Eden za epoką przed potopem)
  const layer = document.getElementById("backdrop");
  if (!layer) return;
  if (backdrop) {
    if (layer.dataset.src !== backdrop) {
      layer.style.backgroundImage = `url("${backdrop}")`;
      layer.dataset.src = backdrop;
    }
    layer.classList.add("is-on");
  } else {
    layer.classList.remove("is-on");
  }
}

/* Elementy z data-theme (intro, epoki, zakończenie sceny) ustawiają kolory i tło,
   gdy przecinają środek ekranu. Przy kilku naraz wygrywa najgłębszy/najpóźniejszy. */
function watchEras(container) {
  const active = new Set();
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) active.add(entry.target);
        else active.delete(entry.target);
      });
      const winner = [...active].sort((a, b) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
      ).pop();
      if (winner) setTheme(winner.dataset);
    },
    { rootMargin: "-50% 0px -50% 0px" }
  );
  container.querySelectorAll("[data-theme]").forEach((node) => observer.observe(node));
  const intro = document.getElementById("intro"); // powrót do intro = kolory startowe
  if (intro) observer.observe(intro);
  state.observers.push(observer);
}

/* ---------- Pojawianie się przy przewijaniu ---------- */

function watchReveals(container, animate) {
  const items = container.querySelectorAll(".reveal");
  if (prefersReducedMotion || !animate) {
    items.forEach((item) => item.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -12% 0px" }
  );
  items.forEach((item) => observer.observe(item));
  state.observers.push(observer);
}

function mountTimeline({ animate = true } = {}) {
  state.observers.forEach((o) => o.disconnect());
  state.observers = [];
  state.scenes.forEach((scene) => scene.destroy());
  const container = document.getElementById("timeline");
  renderTimeline(container);
  addNextButtons(container);
  addThreadNav(container);
  state.scenes = [...container.querySelectorAll(".cosmos")].map((root) => window.Cosmos.mount(root));
  watchEras(container);
  watchReveals(container, animate);
  window.Lifespans?.mount(container, {
    data: state.lifespans,
    ui, tr, formatYear, formatDuration,
    adamYears: (year) => tr(state.i18n.adamYears.year).replace("{n}", sinceAdam(year)),
  });
}

/* ---------- Paralaksa intro ---------- */

function initParallax() {
  const intro = document.getElementById("intro");
  if (!intro || prefersReducedMotion) return;

  const layers = intro.querySelectorAll("[data-speed]");
  const content = intro.querySelector(".intro__content");
  let ticking = false;

  function update() {
    const y = window.scrollY;
    const h = intro.offsetHeight;
    if (y <= h) {
      layers.forEach((layer) => {
        const speed = parseFloat(layer.dataset.speed) || 0;
        layer.style.transform = `translate3d(0, ${y * speed}px, 0)`;
      });
      if (content) content.style.opacity = String(Math.max(0, 1 - y / (h * 0.7)));
    }
    ticking = false;
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
  update();
}

/* ---------- Start ---------- */

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

function showError(error) {
  console.error(error);
  const container = document.getElementById("timeline");
  const msg = el("p", "timeline__status timeline__status--error");
  // Gdy i18n się nie wczytało, komunikat po polsku
  msg.textContent = location.protocol === "file:"
    ? (state.i18n ? ui("errorFile") : "Uruchom stronę przez lokalny serwer (np. Live Server w VS Code).")
    : (state.i18n ? ui("errorGeneric") : "Nie udało się wczytać osi czasu.");
  container.replaceChildren(msg);
}

async function init() {
  initParallax();
  document.querySelector(".intro__scroll")?.addEventListener("click", (e) => {
    const timeline = document.getElementById("timeline");
    if (!timeline) return;
    e.preventDefault();
    smoothScrollTo(window.scrollY + timeline.getBoundingClientRect().top);
  });
  try {
    const [i18n, data, lifespans] = await Promise.all([
      fetchJson(I18N_URL),
      fetchJson(EVENTS_URL),
      fetchJson(LIFESPANS_URL).catch(() => null), // panel „Kto wtedy żył?” jest opcjonalny
    ]);
    state.i18n = i18n;
    state.data = resolveToday(data);
    state.lifespans = lifespans;
    state.lang = detectLanguage(Object.keys(i18n.languages));

    applyStaticTexts();
    renderLanguageSwitch();
    mountTimeline();
  } catch (error) {
    showError(error);
  }
}

init();
