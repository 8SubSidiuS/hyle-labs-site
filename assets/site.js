(() => {
    "use strict";

    const languagePaths = Object.freeze({
        fr: "/",
        en: "/en/",
        es: "/es/",
        zh: "/zh/"
    });

    const normalizeLanguage = (value) => {
        if (!value) return null;
        const normalized = String(value).trim().toLowerCase();
        if (normalized.startsWith("fr")) return "fr";
        if (normalized.startsWith("en")) return "en";
        if (normalized.startsWith("es")) return "es";
        if (
            normalized.startsWith("zh") ||
            normalized === "cn" ||
            normalized === "mandarin" ||
            normalized === "中文"
        ) {
            return "zh";
        }
        return null;
    };

    // Preserve old ?lang= links while keeping one crawlable URL per locale.
    const queryLanguage = normalizeLanguage(
        new URLSearchParams(window.location.search).get("lang")
    );
    if (queryLanguage && window.location.protocol !== "file:") {
        const legacyUrl = new URL(window.location.href);
        legacyUrl.searchParams.delete("lang");
        window.location.replace(
            `${languagePaths[queryLanguage]}${legacyUrl.search}${legacyUrl.hash}`
        );
        return;
    }

    // Remove locale choices used by the former client-side translation runtime.
    try {
        localStorage.removeItem("hyle-labs-language");
        sessionStorage.removeItem("hyle-labs-language");
    } catch {
        // Storage can be unavailable in private browsing or hardened browsers.
    }

    const year = document.getElementById("year");
    if (year) year.textContent = String(new Date().getFullYear());

    const dialog = document.getElementById("cinema");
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
        if (id) document.getElementById(id).scrollIntoView();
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

    const loop = document.getElementById("sculpture");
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

    const screen = document.getElementById("screen");
    const cards = [...document.querySelectorAll("#produits article")];
    const next = document.getElementById("next");
    const locale = document.documentElement.dataset.siteLocale;
    const story = dialog.querySelector(".story");
    const title = document.getElementById("film-title");
    function show(card) {
        const other = cards.find(item => item !== card);
        title.textContent = card.querySelector("h3").textContent;
        screen.setAttribute("aria-label", title.textContent);
        story.open = false;
        story.querySelector("p").textContent = card.querySelector(".story p").textContent;
        next.querySelector("strong").textContent = other.querySelector("h3").textContent;
        next.onclick = () => show(other);
        screen.pause();
        screen.replaceChildren();
        screen.poster = card.querySelector("img").src;
        screen.src = card.querySelector(".poster").href;
        const track = document.createElement("track");
        track.kind = "captions";
        track.label = document.querySelector(".language-button[aria-current]").textContent;
        track.srclang = document.documentElement.lang;
        track.src = "/assets/films/" + card.id + "-" + locale + ".vtt";
        screen.append(track);
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop = 0;
        sync();
        screen.play().catch(() => { /* Native controls remain available. */ });
    }
    if (!dialog.showModal) return;
    const reel = document.querySelector(".reel");
    reel.hidden = false;
    reel.onclick = () => show(cards[0]);
    for (const button of document.querySelectorAll(".example")) {
        const panel = document.getElementById(button.dataset.for + "-case");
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
    const copy = document.getElementById("copy");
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
        screen.pause();
        screen.replaceChildren();
        screen.removeAttribute("src");
        screen.load();
        sync();
    });
})();
