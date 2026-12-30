/* =========================================================
   Minimapa — cała historia od Adama do dziś w prawdziwej skali
   Wysokość każdej epoki na pasku = jej liczba lat. Epoki bez dat
   (Stwarzanie, Przyszłość) to rozmyte końce paska, poza skalą.
   Rok przy znaczniku liczy ta sama funkcja, co panel „Kto wtedy żył?”.
   ========================================================= */

(function () {
  const TICKS = [-4000, -3000, -2000, -1000, 1, 1000, 2000]; // podziałka co ok. 1000 lat
  const LABEL_MS = 1400; // jak długo rok zostaje na małym ekranie po przewinięciu

  // Rachuba astronomiczna (bez roku 0) — tak jak w script.js
  const toAstro = (y) => (y < 0 ? y + 1 : y);
  const isDated = (y) => typeof y === "number";

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  let current = null;

  function mount(container, { eras, ui, tr, formatYear, scrollTo }) {
    current?.destroy();
    current = null;

    const dated = eras.filter((e) => isDated(e.start) && isDated(e.end));
    if (!dated.length || !window.Lifespans) return;

    const from = toAstro(dated[0].start);
    const to = toAstro(dated[dated.length - 1].end);
    const percent = (year) => ((toAstro(year) - from) / (to - from)) * 100;

    const nav = el("nav", "minimap");
    nav.setAttribute("aria-label", ui("minimapLabel"));
    const scale = el("div", "minimap__scale");
    const tip = el("div", "minimap__tip");
    tip.setAttribute("aria-hidden", "true");
    const caps = {};

    // Przycisk epoki: przenosi do jej nagłówka; po najechaniu lub fokusie pokazuje nazwę i lata
    function eraButton(era, className) {
      const section = document.getElementById(era.id);
      const range = section?.querySelector(".era__range")?.textContent ?? "";
      const duration = section?.querySelector(".era__duration")?.textContent ?? "";
      const info = [range, duration].filter(Boolean).join(" · ");
      const btn = el("button", `minimap__era ${className}`);
      btn.type = "button";
      btn.dataset.era = era.id;
      btn.style.setProperty("--era", era.accent);
      btn.setAttribute("aria-label", `${tr(era.title)}, ${info}`);
      btn.addEventListener("click", () => scrollTo(section?.querySelector(".era__header") ?? section));

      const show = () => {
        tip.replaceChildren(el("strong", null, tr(era.title)), el("span", null, info));
        const box = btn.getBoundingClientRect();
        tip.style.top = `${box.top + box.height / 2 - nav.getBoundingClientRect().top}px`;
        nav.classList.add("has-tip");
      };
      const hide = () => nav.classList.remove("has-tip");
      btn.addEventListener("pointerenter", show);
      btn.addEventListener("pointerleave", hide);
      btn.addEventListener("focus", () => { if (btn.matches(":focus-visible")) show(); });
      btn.addEventListener("blur", hide);
      return btn;
    }

    dated.forEach((era) => {
      const btn = eraButton(era, "");
      btn.style.top = `${percent(era.start)}%`;
      btn.style.height = `${percent(era.end) - percent(era.start)}%`;
      scale.append(btn);
    });

    TICKS.forEach((year) => {
      if (toAstro(year) < from || toAstro(year) > to) return;
      const tick = el("span", "minimap__tick", formatYear(year));
      tick.setAttribute("aria-hidden", "true");
      tick.style.top = `${percent(year)}%`;
      scale.append(tick);
    });

    const firstIndex = eras.indexOf(dated[0]);
    const before = eras.slice(0, firstIndex).pop();
    const after = eras.slice(eras.indexOf(dated[dated.length - 1]) + 1)[0];
    if (before) caps.before = eraButton(before, "minimap__cap minimap__cap--before");
    if (after) caps.after = eraButton(after, "minimap__cap minimap__cap--after");

    const marker = el("div", "minimap__marker");
    marker.setAttribute("aria-hidden", "true");
    const label = el("span", "minimap__year");
    marker.append(label);

    nav.append(...[caps.before, scale, caps.after, marker, tip].filter(Boolean));
    document.body.append(nav);

    const sections = eras.map((era) => ({ era, node: document.getElementById(era.id) }));
    let ticking = false;
    let labelTimer = null;
    let lastId = null;

    function update() {
      ticking = false;
      const mid = window.innerHeight / 2;
      const visible = container.getBoundingClientRect().top < mid;
      nav.classList.toggle("is-visible", visible);
      nav.inert = !visible;
      if (!visible) return;

      // Epoka na środku ekranu (między epokami: ostatnia, która już się zaczęła)
      let here = sections[0];
      sections.forEach((s) => { if (s.node.getBoundingClientRect().top <= mid) here = s; });
      const { era, node } = here;

      const cap = era === before ? caps.before : era === after ? caps.after : null;
      if (cap) {
        // Poza skalą: znacznik idzie przez rozmyty koniec paska razem z przewijaniem
        const box = node.getBoundingClientRect();
        const progress = Math.min(1, Math.max(0, (mid - box.top) / box.height));
        marker.style.top = `${cap.offsetTop + progress * cap.offsetHeight}px`;
        label.textContent = tr(era.title);
      } else {
        const year = window.Lifespans.yearAtCenter(container) ?? era.start;
        marker.style.top = `${scale.offsetTop + (percent(year) / 100) * scale.offsetHeight}px`;
        // Epoka z wydarzeniami bez ustalonego roku (np. sędziowie) → „ok.”
        const vague = (era.events ?? []).some((e) => !isDated(e.year) && !e.yearRange);
        label.textContent = formatYear(year, vague ? "approx" : null);
      }

      // Data z podziałki znika, gdy zasłania ją etykieta znacznika
      const at = marker.offsetTop + marker.offsetHeight / 2;
      scale.querySelectorAll(".minimap__tick").forEach((tick) => {
        tick.classList.toggle("is-covered", Math.abs(scale.offsetTop + tick.offsetTop - at) < 22);
      });

      if (era.id !== lastId) {
        lastId = era.id;
        nav.querySelectorAll(".minimap__era").forEach((btn) => {
          if (btn.dataset.era === era.id) btn.setAttribute("aria-current", "true");
          else btn.removeAttribute("aria-current");
        });
      }
    }

    function onScroll() {
      nav.classList.add("is-moving");
      clearTimeout(labelTimer);
      labelTimer = setTimeout(() => nav.classList.remove("is-moving"), LABEL_MS);
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();

    current = {
      destroy() {
        clearTimeout(labelTimer);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
        nav.remove();
      },
    };
  }

  window.Minimap = { mount };
})();
