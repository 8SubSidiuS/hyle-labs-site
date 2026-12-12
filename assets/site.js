(() => {
  "use strict";

  const find = (selector, root = document) => root.querySelector(selector);
  const all = selector => document.querySelectorAll(selector);
  const byId = id => document.getElementById(id);
  const url = new URL(window.location.href);
  const lang = url.searchParams.get("lang")?.trim().toLowerCase();
  const localeCode = ["cn", "mandarin", "中文"].includes(lang) ? "zh" : lang?.slice(0, 2);
  if (["fr", "en", "es", "zh"].includes(localeCode) && window.location.protocol !== "file:") {
    url.searchParams.delete("lang");
    window.location.replace((localeCode === "fr" ? "/" : "/" + localeCode + "/") + url.search + url.hash);
    return;
  }
  try {
    localStorage.removeItem("hyle-labs-language");
    sessionStorage.removeItem("hyle-labs-language");
  } catch { /* Storage is optional. */ }

  const year = byId("year");
  if (year) year.textContent = String(new Date().getFullYear());

  const dialog = byId("cinema");
  if (!dialog) return;
  // Legacy anchors.
  function legacy() {
    const hash = location.hash.slice(1);
    const id = {questions:"faq", "hyle-labs":"studio", contenu:"main"}[hash];
    if (typeof id === "string") byId(id).scrollIntoView();
    if (/^(commencer|probleme|fonctionnement|difference|capture-reelle|cout-ia|souverainete)$/.test(hash)) {
      byId("taveni").scrollIntoView();
    }
  }
  window.addEventListener("hashchange", legacy);
  legacy();
  const menus = all("header details, footer details");
  document.addEventListener("click", event => {
    for (const menu of menus) {
      if (!menu.contains(event.target) || event.target.closest("a")) menu.open = false;
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    for (const menu of menus) {
      if (menu.open) {
        menu.open = false;
        find("summary", menu).focus();
      }
    }
  });

  const loop = byId("sculpture");
  const toggle = find(".toggle");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const net = navigator.connection;
  let enabled = !reduced.matches && !net?.saveData &&
    !/2g|3g/.test(net?.effectiveType || "") && !matchMedia("(max-width: 700px)").matches;
  let visible = false;
  function label() {
    toggle.setAttribute("aria-label", loop.paused ? toggle.dataset.play : toggle.dataset.pause);
    toggle.classList.toggle("running", !loop.paused);
  }
  function sync() {
    if (!enabled || !visible || document.hidden || find("dialog[open]")) {
      loop.pause();
      return;
    }
    if (!loop.src) loop.src = loop.dataset.src;
    loop.play().catch(label);
  }
  loop.onplaying = () => { loop.classList.add("ready"); label(); };
  loop.onpause = label;
  loop.onerror = () => { toggle.hidden = true; loop.classList.remove("ready"); };
  toggle.addEventListener("click", () => {
    enabled = loop.paused;
    sync();
  });
  label();
  toggle.hidden = false;
  reduced.addEventListener("change", () => { enabled = false; sync(); });
  document.addEventListener("visibilitychange", sync);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(loop);
  } else visible = true;

  const screen = byId("screen");
  const cards = [...all("#produits article")];
  const next = byId("next");
  const html = document.documentElement;
  const passages = byId("passages");
  const explore = byId("explore-case");
  function followNarration() {
    let current;
    for (const button of all("#passages button")) {
      if (+button.value <= screen.currentTime) current = button;
    }
    const last = find("[aria-current]", passages);
    if (last === current) return;
    last?.removeAttribute("aria-current");
    current?.setAttribute("aria-current", "time");
  }
  function play() {
    screen.play().catch(() => {});
  }
  function setPassages(card) {
    passages.replaceChildren();
    for (const line of card.querySelectorAll(".story [data-start]")) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      const stamp = document.createElement("span");
      button.value = line.dataset.start;
      stamp.textContent = "0:" + String(Math.floor(button.value)).padStart(2, "0");
      button.append(stamp, line.textContent);
      button.onclick = e => {
        if (e.detail) dialog.scrollTop = 0;
        screen.currentTime = +button.value;
        play();
      };
      item.append(button);
      passages.append(item);
    }
  }
  screen.ontimeupdate = screen.onseeked = followNarration;
  screen.onplaying = () => dialog.classList.remove("finished");
  screen.onended = () => dialog.classList.add("finished");
  const title = byId("film-title");
  function show(card) {
    const other = cards.find(c => c !== card);
    title.textContent = find(".film-label strong", card).textContent;
    screen.setAttribute("aria-label", find("h3", card).textContent + " · " + title.textContent);
    dialog.dataset.product = card.id;
    dialog.classList.remove("finished");
    setPassages(card);
    const example = find('#studio .example[data-for="' + card.id + '"]');
    find("span", explore).textContent = find("span", example).textContent;
    explore.onclick = () => {
      screen.pause();
      dialog.close();
      example.click();
    };
    find("strong", next).textContent = find("h3", other).textContent;
    next.onclick = () => show(other);
    const cc = screen.textTracks[0]?.mode === "showing";
    screen.pause();
    screen.replaceChildren();
    const poster = find(".poster", card);
    const portrait = matchMedia("(max-width: 700px) and (orientation: portrait)").matches;
    dialog.classList.toggle("portrait", portrait);
    screen.poster = portrait ? find('[data-film="' + card.id + '"] img').src : find("img", card).src;
    screen.src = portrait ? poster.dataset.portrait : poster.href;
    followNarration();
    const track = document.createElement("track");
    track.kind = "captions";
    track.label = find(".language-button[aria-current]").textContent;
    track.srclang = html.lang;
    track.src = "/assets/films/" + card.id + "-" + html.dataset.siteLocale + ".vtt";
    screen.append(track);
    if (cc) track.track.mode = "showing";
    openPanel(dialog);
    play();
  }
  if (!dialog.showModal) return;
  const films = byId("films");
  function openPanel(panel) {
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    sync();
  }
  const reel = find(".reel");
  reel.hidden = false;
  reel.onclick = () => openPanel(films);
  for (const button of all("[data-film]")) {
    button.onclick = () => {
      films.close();
      show(byId(button.dataset.film));
    };
  }
  for (const button of all(".example")) {
    const panel = byId(button.dataset.for + "-case");
    button.hidden = false;
    button.onclick = () => {
      find("input", panel).checked = true;
      openPanel(panel);
    };
  }
  for (const panel of all("dialog")) {
    panel.onclose = sync;
    panel.onclick = e => { if (e.target === panel) panel.close(); };
  }
  const copy = byId("copy");
  if (navigator.clipboard?.writeText) {
    copy.hidden = false;
    let timer;
    copy.onclick = async () => {
      const status = copy.nextElementSibling;
      try {
        await navigator.clipboard.writeText(copy.previousElementSibling.textContent.trim());
        status.textContent = copy.dataset.ok;
      } catch {
        status.textContent = copy.dataset.fallback;
      }
      clearTimeout(timer);
      timer = setTimeout(() => { status.textContent = ""; }, 3000);
    };
  }
  for (const card of cards) {
    find(".poster", card).addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(card);
    });
  }
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    screen.pause();
    screen.replaceChildren();
    screen.removeAttribute("src");
    screen.load();
  });
})();
