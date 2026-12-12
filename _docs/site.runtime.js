(() => {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);
  const all = s => document.querySelectorAll(s);
  const get = id => document.getElementById(id);
  const loc = window.location;
  const url = new URL(loc.href);
  const lang = url.searchParams.get("lang")?.trim().toLowerCase();
  const code = ["cn", "mandarin", "中文"].includes(lang) ? "zh" : lang?.slice(0, 2);
  if (["fr", "en", "es", "zh"].includes(code) && loc.protocol !== "file:") {
    url.searchParams.delete("lang");
    loc.replace((code === "fr" ? "/" : "/" + code + "/") + url.search + url.hash);
    return;
  }
  try {
    localStorage.removeItem("hyle-labs-language");
    sessionStorage.removeItem("hyle-labs-language");
  } catch {}

  const year = get("year");
  if (!year) return;
  year.textContent = new Date().getFullYear();

  const dialog = get("cinema");

  function navigate() {
    const hash = loc.hash.slice(1);
    const match = /^film-(taveni|compagnon)-([1-6])$/.exec(hash);
    if (match) return show(get(match[1]), +match[2]);
    const id = {questions:"faq", "hyle-labs":"studio", contenu:"main"}[hash];
    if (typeof id === "string") get(id).scrollIntoView();
    if (/^(commencer|probleme|fonctionnement|difference|capture-reelle|cout-ia|souverainete)$/.test(hash)) {
      get("taveni").scrollIntoView();
    }
  }

  const menus = all("header details,footer details");
  document.onclick = e => {
    for (const menu of menus) {
      if (!menu.contains(e.target) || e.target.closest("a")) menu.open = false;
    }
  };
  document.onkeydown = e => {
    if (e.key !== "Escape") return;
    for (const menu of menus) {
      if (menu.open) {
        menu.open = false;
        $("summary", menu).focus();
      }
    }
  };

  const film = get("long");
  get("feature").onclick = e => {
    e.preventDefault();
    const a = e.currentTarget;
    a.hidden = true;
    film.src = a.href;
    film.hidden = false;
    film.focus();
    film.play().catch(() => {});
  };
  if (!dialog) return;
  const loop = get("sculpture");
  const toggle = $(".toggle");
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
    if (!enabled || !visible || document.hidden || $("dialog[open]")) return loop.pause();
    if (!loop.src) loop.src = loop.dataset.src;
    loop.play().catch(label);
  }
  loop.onplaying = () => { loop.classList.add("ready"); label(); };
  loop.onpause = label;
  loop.onerror = () => { toggle.hidden = true; loop.classList.remove("ready"); };
  toggle.onclick = () => {
    enabled = loop.paused;
    sync();
  };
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

  const video = get("screen");
  const cards = [...all("#produits article")];
  const next = get("next");
  const html = document.documentElement;
  const cues = get("passages");
  const explore = get("explore-case");
  const listen = get("listen");
  const status = get("link-status");
  let timer;
  function highlight() {
    if (!listen.hidden) return;
    let active;
    for (const btn of all("#passages button")) {
      if (+btn.value <= video.currentTime) active = btn;
    }
    const last = $("[aria-current]", cues);
    if (last === active) return;
    last?.removeAttribute("aria-current");
    active?.setAttribute("aria-current", "time");
  }
  function play(start = 0) {
    listen.hidden = true;
    video.controls = true;
    if (!video.src) video.src = video.dataset.src;
    video.currentTime = start;
    video.play().catch(() => {});
  }
  get("replay").onclick = () => play();
  cues.onclick = async e => {
    const btn = e.target.closest("button");
    if (btn) {
      if (e.detail) dialog.scrollTop = 0;
      play(+btn.value);
    }
    const link = e.target.closest("a");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const href = loc.origin + loc.pathname + link.hash;
    try {
      await navigator.clipboard.writeText(href);
      status.value = status.dataset.ok + " · " + $("span", link.parentNode).textContent;
      clearTimeout(timer);
      timer = setTimeout(() => status.value = "", 2200);
    } catch { prompt(cues.dataset.label, href); }
  };
  video.ontimeupdate = video.onseeked = highlight;
  video.onplaying = () => dialog.classList.remove("finished");
  video.onended = () => {
    if (!document.fullscreenElement && !video.webkitDisplayingFullscreen) video.controls = false;
    dialog.classList.add("finished");
  };
  const title = get("film-title");
  function show(card, cue) {
    const other = cards.find(c => c !== card);
    title.textContent = $(".film-label strong", card).textContent;
    video.setAttribute("aria-label", $("h3", card).textContent + " · " + title.textContent);
    dialog.dataset.product = card.id;
    dialog.classList.remove("finished");
    status.value = "";
    cues.replaceChildren($("template", card).content.cloneNode(true));
    const example = $('#studio .example[data-for="' + card.id + '"]');
    $("span", explore).textContent = $("span", example).textContent;
    explore.onclick = () => {
      video.pause();
      dialog.close();
      example.click();
    };
    $("strong", next).textContent = $("h3", other).textContent;
    next.onclick = () => { unlink(); show(other); };
    const cc = video.textTracks[0]?.mode === "showing";
    reset();
    const poster = $(".poster", card);
    const portrait = matchMedia("(max-width: 700px) and (orientation: portrait)").matches;
    dialog.classList.toggle("portrait", portrait);
    video.poster = portrait ? $('[data-film="' + card.id + '"] img').src : $("img", card).src;
    video.dataset.src = portrait ? poster.dataset.portrait : poster.href;
    const track = document.createElement("track");
    track.kind = "captions";
    track.label = $(".language-button[aria-current]").textContent;
    track.srclang = html.lang;
    track.src = "/assets/films/" + card.id + "-" + html.dataset.siteLocale + ".vtt";
    video.append(track);
    if (cc) track.track.mode = "showing";
    openPanel(dialog);
    if (!cue) return play();
    const btn = cues.children[cue - 1].firstChild;
    btn.setAttribute("aria-current", "time");
    $(".excerpt", listen).textContent = $("b", btn).textContent;
    $("time", listen).textContent = $("span", btn).textContent;
    video.controls = false;
    listen.hidden = false;
    listen.onclick = () => play(+btn.value);
  }
  if (!dialog.showModal) return;
  const films = get("films");
  get("manifest-link").onclick = () => films.close();
  function openPanel(panel) {
    film.pause();
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    sync();
  }
  const reel = $(".reel");
  reel.hidden = false;
  reel.onclick = () => openPanel(films);
  for (const btn of all("[data-film]")) {
    btn.onclick = () => {
      films.close();
      show(get(btn.dataset.film));
    };
  }
  for (const btn of all(".example")) {
    const panel = get(btn.dataset.for + "-case");
    btn.hidden = false;
    btn.onclick = () => {
      $("input", panel).checked = true;
      openPanel(panel);
    };
  }
  for (const panel of all("dialog")) {
    panel.onclose = sync;
    panel.onclick = e => { if (e.target === panel) panel.close(); };
  }
  const copy = get("copy");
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
      timer = setTimeout(() => status.textContent = "", 3000);
    };
  }
  for (const card of cards) {
    $(".poster", card).onclick = e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      show(card);
    };
  }

  window.onhashchange = navigate;
  navigate();
  dialog.onclose = () => {
    if (dialog.open) return;
    unlink();
    reset();
    sync();
  };
  function unlink() {
    if (loc.hash.startsWith("#film-")) history.replaceState(null, "", loc.pathname + loc.search);
  }
  function reset() {
    video.pause();
    video.replaceChildren();
    video.removeAttribute("src");
    video.load();
  }
})();
