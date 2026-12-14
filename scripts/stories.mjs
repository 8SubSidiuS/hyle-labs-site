import { readFileSync } from "node:fs";
import { load } from "cheerio";
import assert from "node:assert/strict";

const locales = ["fr", "en", "es", "zh"];
const labels = ["Français", "English", "Español", "中文"];
const timestamp = t => new Date(Math.round(t * 1000)).toISOString().slice(11, 23);
const films = { manifeste: 62, memoire: 78, voyage: 78 };

function rows(name, language) {
    const lines = readFileSync(new URL("../_docs/" + name + ".txt", import.meta.url), "utf8").trim().split(/\r?\n/);
    return lines.map(line => {
        const [key, ...cells] = line.split("|");
        assert(cells.length === locales.length && cells.every(c => c.trim() && !/[<>]/.test(c)), line);
        return [key, cells[locales.indexOf(language)]];
    });
}

export function captions(name, language) {
    const data = rows(name, language);
    return data.map(([time, text], i) => {
        const end = Number(data[i+1]?.[0] ?? films[name] - 2);
        assert(+time >= 0 && +time < end && end <= films[name]);
        return { time: +time, end, text };
    });
}

export function longTracks(artifacts) {
    for (const language of locales) {
        for (const name of Object.keys(films)) {
            const lines = captions(name, language).map(({ time, end, text }) =>
                timestamp(time) + " --> " + timestamp(end) + "\n" + text);
            artifacts.set("assets/films/" + name + "-" + language + ".vtt", "WEBVTT\n\n" + lines.join("\n\n") + "\n");
        }
    }
}

// Group by cue index so navigation, transcripts and captions stay in sync.
const chapterCues = {
    manifeste: [[0, "listening"], [4, "attention"], [8, "detour"], [11, "outlook"]],
    memoire: [[0, "project"], [6, "incident"], [10, "revise"], [15, "confirm"]],
    voyage: [[0, "tickets"], [5, "stages"], [9, "rain"], [14, "choice"]]
};

// Keep the original French asset URLs for existing links.
export function localizedStem(name, language) {
    return language === "fr" ? name : name + "-" + language;
}

function feature(name, language, title, dict) {
    const copy = Object.fromEntries(rows("stories", language));
    const tracks = locales.map((code, i) =>
        `<track kind="captions" label="${labels[i]}" srclang="${code}" src="/assets/films/${name}-${code}.vtt"${code === language ? " default" : ""}>`).join("");
    const lines = captions(name, language);
    const groups = chapterCues[name].map(([index, key], i, list) => {
        const start = index ? lines[index].time : 0;
        const text = lines.slice(index, list[i + 1]?.[0]).map(c => c.text).join(language === "zh" ? "" : " ");
        const stamp = timestamp(start).slice(4, 8);
        return { start, text, label: copy[key], stamp };
    });
    const chapterButtons = groups.map(({ start, stamp, label }) =>
        `<button value="${start}"><time>${stamp}</time><span>${label}</span></button>`).join("");
    const text = groups.map(({ text, stamp, label, start }) =>
        `<section><button hidden value="${start}"><svg aria-hidden="true"><use href="#triangle"/></svg>${stamp} · ${label}</button><div>${text}</div></section>`).join("");
    const duration = name === "manifeste" ? "1:02" : "1:18";
    return `<figure class="feature">
        <a id="feature" href="/assets/films/${localizedStem(name, language)}.mp4" aria-haspopup="dialog" aria-label="${title} ${duration} · ${copy.film}">
            <img width="1280" height="720" src="/assets/films/${localizedStem(name, language)}-cover.webp" alt="" ${name === "manifeste" ? 'loading="lazy"' : 'fetchpriority="high"'}>
            <span><svg aria-hidden="true"><use href="#triangle"/></svg>${title} <time>${duration}</time></span>
        </a>
        <dialog id="theater" aria-labelledby="long-title">
            <div class="bar">
                <h2 id="long-title">${title}</h2><small>${copy.audio}</small>
                <button class="cc" aria-label="${copy.cc}" title="${copy.cc}" aria-pressed="true"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10a2.5 2.5 0 1 0 0 4m7-4a2.5 2.5 0 1 0 0 4"/></svg></button>
                <form method="dialog"><button class="round" aria-label="${dict.close}" autofocus><svg aria-hidden="true"><use href="#cross"/></svg></button></form>
            </div>
            <video id="long" aria-label="${title}" controls playsinline preload="none">${tracks}</video>
            <button class="retry" hidden>${copy.issue}</button>
            <nav aria-label="${copy.chapters}">${chapterButtons}</nav>
        </dialog>
        <figcaption><small>${copy.audio}</small><details><summary>${dict.transcript}</summary>${text}</details></figcaption>
    </figure>`;
}

const taveniLogo = '<svg class="taveni-logo" aria-hidden="true" focusable="false" viewBox="0 0 2955 732"><use href="#taveni-wordmark"/></svg><i class="taveni-label">Taveni</i>';

export function addStories($, language, dict, root) {
    $("[data-taveni-logo]").replaceWith(taveniLogo);
    const copy = Object.fromEntries(rows("stories", language));
    $(".poster, .covers button[data-film]").each((_, node) => {
        $(node).append($("<small>").addClass("spoken").text(copy.spoken));
    });
    $("#manifeste").html(feature("manifeste", language, copy.manifest, dict));
    $("#films .covers").after(`<nav class="full-films" aria-label="${dict.gallery}">
        <a id="manifest-link" href="#manifeste"><span>Hylé Labs</span>${copy.manifest}<time>1:02</time></a>
        <a href="${root}taveni/"><span>${taveniLogo}</span>${copy.tFilm}<time>1:18</time></a>
        <a href="${root}odalio/"><span>Odalio</span>${copy.cFilm}<time>1:18</time></a>
    </nav>`);
    for (const name of ["taveni","odalio"]) {
        $('header a[href="#' + name + '"]').attr("href", root + name + "/");
        $("#" + name + " .read-product").attr("href", root + name + "/");
    }
}

export function productPage(html, language, name, contract, routes, origin) {
    const $ = load(html);
    const copy = Object.fromEntries(rows("stories", language));
    const dict = contract.translations[language];
    const isTeam = name === "taveni";
    const brand = isTeam ? "Taveni" : "Odalio";
    const other = isTeam ? "Odalio" : "Taveni";
    const root = routes[language];
    const path = name + "/";
    const prefix = isTeam ? "t" : "c";
    const t = key => copy[prefix + key];
    const url = origin + root + path;
    const title = brand + " · " + t("Title") + " | Hylé Labs";
    $("title").text(title);
    $('meta[property="og:title"],meta[name="twitter:title"]').attr("content", title);
    $('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]').attr("content", t("Intro"));
    $('link[rel="canonical"]').attr("href", url);
    $('meta[property="og:url"]').attr("content", url);
    const schema = $('script[type="application/ld+json"]');
    const graph = JSON.parse(schema.text())["@graph"];
    const app = graph.find(item => item.name === brand);
    schema.text(JSON.stringify({"@context":"https://schema.org","@graph":[graph.find(item => item["@type"] === "Organization"),
        {...app, url, "@id":url+"#product", description:t("Intro")} ]}, null, 2));
    $('link[rel="alternate"],.language-button').each((_, node) => {
        $(node).attr("href", $(node).attr("href") + path);
    });
    $(".brand").attr("href", root);
    $('header nav a[href^="#"],header .catalog a[href^="#"]').each((_, node) => {
        const id = $(node).attr("href").slice(1);
        $(node).attr("href", root + (["taveni","odalio"].includes(id) ? id + "/" : "#" + id));
    });
    $("dialog").remove();
    const parts = [1,2,3];
    const options = parts.map(i => `<label><input type="radio" name="stage" aria-controls="moment${i}" ${i === 1 ? "checked" : ""}><span>${t(i)}</span></label>`).join("");
    const moments = parts.map(i => {
        const visual = isTeam
            ? `<div class="stores" aria-hidden="true" data-count="${i === 1 ? 120 : 12}">${"<i></i>".repeat(120)}</div>`
            : `<img width="1095" height="579" src="/assets/screens/${localizedStem("odalio", language)}-${i === 3 ? "rain" : "sun"}.webp" alt="${dict[i === 3 ? "cAfterAlt" : "cBeforeAlt"]}" loading="lazy">`;
        return `<section class="moment" id="moment${i}">
            <div><h3>${t("At"+i)}</h3><blockquote>${t("Q"+i)}</blockquote><p>${t("R"+i)}</p></div>
            ${visual}
        </section>`;
    }).join("");
    $("main").attr("class","product "+name).html(`
        <section class="wrap opening">
            <div><h1><span>${isTeam ? taveniLogo : '<svg aria-hidden="true"><use href="#sun"/></svg>Odalio'}</span>${t("Title")}</h1>
            <p>${t("Intro")}</p><a class="pill" href="#scenario">${dict.example}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v17m-7-7 7 7 7-7"/></svg></a>
            <small class="state">${dict[prefix+"Status"]}</small></div>
            ${feature(isTeam?"memoire":"voyage", language, t("Film"), dict)}
        </section>
        <section id="scenario"><div class="wrap">
            <span class="eyebrow">${dict.sample}</span>
            <h2>${t("Question")}</h2><p>${t("Prompt")}</p>
            <fieldset><legend>${isTeam ? dict.source : dict.stop}</legend>
                ${options}
                <div aria-live="polite">${moments}</div>
            </fieldset>
            <small>${copy.note}</small>
        </div></section>
        <section class="wrap takeaway">
            <div><span class="eyebrow">${t("How")}</span><h2>${t("Why")}</h2></div>
            <div><p>${t("Detail")}</p><a class="read-product" href="${root}#film-${name}-1">${dict[prefix+"Film"]} · 0:24<svg aria-hidden="true"><use href="#triangle"/></svg></a></div>
        </section>
        <section class="wrap enquiry" id="contact"><div><strong>${dict[prefix+"Status"]}</strong><p>${t("Ask")}</p></div>
            <a class="pill" href="${dict[brand+"Link"]}">${dict[prefix+"Mail"]}<svg aria-hidden="true"><use href="#arrow"/></svg></a></section>
        <a class="wrap also" href="${root+other.toLowerCase()}/">${copy.other} <strong>${other}</strong><svg aria-hidden="true"><use href="#arrow"/></svg></a>`);
    return $.html().replace(/[ \t]+$/gm,"");
}
