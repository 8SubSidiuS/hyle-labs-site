(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  // Keep old language links working on the static pages.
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
  // Published deep links from the former Taveni landing page.
  const fragments = new Map([
    ["#questions", "faq"], ["#hyle-labs", "studio"], ["#contenu", "main"],
    ["#commencer", "taveni"], ["#probleme", "taveni"], ["#fonctionnement", "taveni"],
    ["#difference", "taveni"], ["#capture-reelle", "taveni"],
    ["#cout-ia", "taveni"], ["#souverainete", "taveni"]
  ]);
  const followLegacyLink = () => {
    const id = fragments.get(window.location.hash);
    if (id) byId(id).scrollIntoView();
  };
  window.addEventListener("hashchange", followLegacyLink);
  followLegacyLink();
  const menus = document.querySelectorAll("header details, footer details");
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
        menu.querySelector("summary").focus();
      }
    }
  });

  const loop = byId("sculpture");
  const toggle = document.querySelector(".toggle");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection;
  let enabled = !reduced.matches && !connection?.saveData &&
    !/2g|3g/.test(connection?.effectiveType || "") && !matchMedia("(max-width: 700px)").matches;
  let visible = false;
  function label() {
    toggle.setAttribute("aria-label", loop.paused ? toggle.dataset.play : toggle.dataset.pause);
    toggle.classList.toggle("running", !loop.paused);
  }
  function sync() {
    if (!enabled || !visible || document.hidden || document.querySelector("dialog[open]")) {
      loop.pause();
      return;
    }
    if (!loop.src) loop.src = loop.dataset.src;
    loop.play().catch(label);
  }
  loop.addEventListener("playing", () => { loop.classList.add("ready"); label(); });
  loop.addEventListener("pause", label);
  loop.addEventListener("error", () => { toggle.hidden = true; loop.classList.remove("ready"); });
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
  const cards = [...document.querySelectorAll("#produits article")];
  const next = byId("next");
  const locale = document.documentElement.dataset.siteLocale;
  const passages = byId("passages");
  const explore = byId("explore-case");
  let cues = [];
  function followNarration() {
    let current;
    for (const cue of cues) if (cue.start <= screen.currentTime) current = cue;
    for (const cue of cues) {
      if (cue === current) cue.button.setAttribute("aria-current", "time");
      else cue.button.removeAttribute("aria-current");
    }
  }
  function setPassages(card) {
    passages.replaceChildren();
    cues = [...card.querySelectorAll(".story [data-start]")].map(line => {
      const start = Number(line.dataset.start);
      const item = document.createElement("li");
      const button = document.createElement("button");
      const stamp = document.createElement("span");
      stamp.textContent = "0:" + String(Math.floor(start)).padStart(2, "0");
      button.append(stamp, line.textContent);
      button.onclick = e => {
        if (e.detail) dialog.scrollTop = 0;
        screen.currentTime = start;
        screen.play().catch(() => {});
      };
      item.append(button);
      passages.append(item);
      return { start, button };
    });
  }
  screen.addEventListener("timeupdate", followNarration);
  screen.addEventListener("seeked", followNarration);
  screen.addEventListener("playing", () => dialog.classList.remove("finished"));
  screen.addEventListener("ended", () => dialog.classList.add("finished"));
  const title = byId("film-title");
  function show(card) {
    const other = cards.find(item => item !== card);
    title.textContent = card.querySelector(".film-label strong").textContent;
    screen.setAttribute("aria-label", card.querySelector("h3").textContent + " · " + title.textContent);
    dialog.dataset.product = card.id;
    dialog.classList.remove("finished");
    setPassages(card);
    const example = document.querySelector('#studio .example[data-for="' + card.id + '"]');
    explore.querySelector("span").textContent = example.querySelector("span").textContent;
    explore.onclick = () => {
      screen.pause();
      dialog.close();
      example.click();
    };
    next.querySelector("strong").textContent = other.querySelector("h3").textContent;
    next.onclick = () => show(other);
    const cc = screen.textTracks[0]?.mode === "showing";
    screen.pause();
    screen.replaceChildren();
    screen.poster = card.querySelector("img").src;
    screen.src = card.querySelector(".poster").href;
    followNarration();
    const track = document.createElement("track");
    track.kind = "captions";
    track.label = document.querySelector(".language-button[aria-current]").textContent;
    track.srclang = document.documentElement.lang;
    track.src = "/assets/films/" + card.id + "-" + locale + ".vtt";
    screen.append(track);
    if (cc) track.track.mode = "showing";
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    sync();
    screen.play().catch(() => {});
  }
  if (!dialog.showModal) return;
  const reel = document.querySelector(".reel");
  reel.hidden = false;
  reel.onclick = () => show(cards[0]);
  for (const button of document.querySelectorAll(".example")) {
    const panel = byId(button.dataset.for + "-case");
    button.hidden = false;
    button.onclick = () => {
      panel.querySelector("input").checked = true;
      panel.showModal();
      panel.scrollTop = 0;
      sync();
    };
    panel.onclose = sync;
    panel.onclick = event => {
      if (event.target === panel) panel.close();
    };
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
    card.querySelector(".poster").addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(card);
    });
  }
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    screen.pause();
    screen.replaceChildren();
    screen.removeAttribute("src");
    screen.load();
    sync();
  });
})();
