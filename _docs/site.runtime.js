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
    const product = url.pathname.match(/^\/(?:en\/|es\/|zh\/)?(taveni|odalio)\/(?:index\.html)?$/);
    loc.replace((code === "fr" ? "/" : "/" + code + "/") + (product ? product[1] + "/" : "") + url.search + url.hash);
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
    // Previously shared home anchors and chapter links still open the same content.
    const original = loc.hash.slice(1);
    const hash = original.replace(/^(film-)?compagnon(?=-|$)/, "$1odalio");
    if (hash !== original && get(hash)) {
      history.replaceState(null, "", loc.pathname + loc.search + "#" + hash);
      get(hash).scrollIntoView();
    }
    const match = /^film-(taveni|odalio)-([1-6])$/.exec(hash);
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

  // Chromium can retain both adjacent cues after a seek on their shared boundary.
  // Seek inside the requested cue, less than one frame past the cut.
  const insideCue = seconds => seconds > 0 ? seconds + 0.01 : 0;
  const film = get("long");
  const theater = get("theater");
  const cover = get("feature");
  const retry = $(".retry", theater);
  const chapters = all("#theater nav button");
  const reader = all(".feature details button");
  const captions = $(".cc", theater);
  const preferred = $("track[default]", film).track;
  const activeTrack = () => [...film.textTracks].find(track => track.mode === "showing");
  let previousTrack = preferred;
  let resumeAt = 0;
  function playLong(time) {
    if (!theater.open) theater.showModal();
    if (dialog) sync();
    retry.hidden = true;
    if (!film.src || film.error) {
      film.poster = $("img", cover).src;
      film.src = cover.href;
    }
    film.currentTime = time;
    film.play().catch(() => {
      if (film.error) retry.hidden = false;
    });
  }
  if (theater.showModal) {
    cover.onclick = e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      playLong(resumeAt);
    };
    for (const button of [...reader, ...chapters]) {
      button.hidden = false;
      button.onclick = () => playLong(insideCue(+button.value));
    }
    film.textTracks.onchange = () => {
      const current = activeTrack();
      if (current) previousTrack = current;
      captions.setAttribute("aria-pressed", String(!!current));
    };
    captions.onclick = () => {
      const track = activeTrack();
      if (track) track.mode = "disabled";
      else previousTrack.mode = "showing";
    };
    film.ontimeupdate = film.onseeked = () => {
      let active = chapters[0];
      for (const button of chapters) {
        if (+button.value <= film.currentTime) active = button;
      }
      if (active.hasAttribute("aria-current")) return;
      for (const button of chapters) button.removeAttribute("aria-current");
      active.setAttribute("aria-current", "time");
    };
    film.onerror = () => { retry.hidden = false; };
    retry.onclick = () => playLong(resumeAt);
    theater.onclose = () => {
      if (theater.open) return;
      resumeAt = film.ended ? 0 : film.currentTime;
      film.pause();
      film.removeAttribute("src");
      film.load();
      if (dialog) sync();
    };
    theater.onclick = e => { if (e.target === theater) theater.close(); };
  }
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
    video.currentTime = insideCue(start);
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
    video.poster = portrait ? poster.dataset.portraitCover : poster.dataset.cover;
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
  for (const panel of all("dialog:not(#theater)")) {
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
