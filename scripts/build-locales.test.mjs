import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { load } from "cheerio";
import vm from "node:vm";

import {
    generateLocalizedArtifacts,
    localeRoutes,
    renderLocalizedPage,
    renderSitemap,
    siteOrigin
} from "./build-locales.mjs";
import { loadSiteContract } from "./site-contract.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceHtml = readFileSync(resolve(repoRoot, "_docs/index.template.html"), "utf8");
const contract = loadSiteContract(repoRoot);

test("each generated page has localized crawlable content and a self-canonical URL", () => {
    for (const language of ["fr", "en", "es", "zh"]) {
        const $ = load(renderLocalizedPage(language, sourceHtml, contract));
        const schema = JSON.parse($('script[type="application/ld+json"]').text());
        const faq = schema["@graph"].find((item) => item["@type"] === "FAQPage");

        assert.equal($("html").attr("lang"), contract.supportedLanguages[language].htmlLang);
        assert.equal($("h1").text().trim(), load(contract.translations[language]["hero.title"]).text());
        assert.equal($('link[rel="canonical"]').attr("href"), `${siteOrigin}${localeRoutes[language]}`);
        assert.equal(faq.mainEntity[0].name, contract.translations[language]["faq.1.q"]);
        assert(!$.html().includes("?lang="));
    }
});

test("a translation change deterministically reaches visible HTML and JSON-LD", () => {
    const sentinelQuestion = "Sentinel crawlable question?";
    const alteredContract = {
        ...contract,
        translations: {
            ...contract.translations,
            en: {
                ...contract.translations.en,
                "faq.1.q": sentinelQuestion
            }
        }
    };
    const $ = load(renderLocalizedPage("en", sourceHtml, alteredContract));
    const schema = JSON.parse($('script[type="application/ld+json"]').text());
    const faq = schema["@graph"].find((item) => item["@type"] === "FAQPage");

    assert.equal($(".faq-1 summary").text().trim(), sentinelQuestion);
    assert.equal(faq.mainEntity[0].name, sentinelQuestion);
});

test("artifact generation is deterministic and keeps the build-time catalog out of pages", () => {
    const first = [...generateLocalizedArtifacts(repoRoot)];
    const second = [...generateLocalizedArtifacts(repoRoot)];

    assert.deepEqual(second, first);
    for (const [relativePath, content] of first) {
        if (!relativePath.endsWith(".html")) continue;
        assert(!content.includes("assets/i18n.js"));
        if (relativePath.endsWith("compagnon/index.html")) {
            assert.match(content, /<meta name="robots" content="noindex">/);
            continue;
        }
        assert.match(
            content,
            /<script src="\/assets\/site\.js\?v=\d{8}(?:-\d+)?" defer(?:="")?><\/script>/
        );
    }
});

test("generation fails closed when a bound translation is missing", () => {
    const translations = {
        ...contract.translations,
        en: { ...contract.translations.en }
    };
    delete translations.en["hero.title"];

    assert.throws(
        () => renderLocalizedPage("en", sourceHtml, { ...contract, translations }),
        /Missing en translation for hero\.title/
    );
});

test("sitemap exposes a reciprocal hreflang cluster for every locale", () => {
    const sitemap = renderSitemap(contract);
    for (const route of Object.values(localeRoutes)) {
        assert(sitemap.includes(`<loc>${siteOrigin}${route}</loc>`));
    }
    for (const language of Object.keys(localeRoutes)) {
        const hreflang = contract.supportedLanguages[language].htmlLang;
        const occurrences = sitemap.match(new RegExp(`hreflang="${hreflang}"`, "g")) || [];
        assert.equal(occurrences.length, 3 * Object.keys(localeRoutes).length);
    }
});

test("the publisher gives each product its own local film, transcript and contact", () => {
    const artifacts = generateLocalizedArtifacts(repoRoot);
    for (const [locale, route] of Object.entries(localeRoutes)) {
        const $ = load(artifacts.get(route.slice(1) + "index.html"));
        const graph = JSON.parse($('script[type="application/ld+json"]').text())["@graph"];
        const publisher = graph.find(item => item["@type"] === "Organization");
        const software = graph.filter(item => item["@type"] === "SoftwareApplication");
        assert.deepEqual(software.map(item => item.name), ["Taveni", "Odalio"]);
        for (const app of software) {
            assert.equal(app.publisher["@id"], publisher["@id"]);
            const name = app.name.toLowerCase();
            const card = $("#" + name);
            const label = card.find(".poster .film-label strong");
            assert.equal(label.length, 1);
            assert.equal(label.text(), contract.translations[locale][name === "taveni" ? "tFilm" : "cFilm"]);
            const suffix = locale === "fr" ? "" : "-" + locale;
            assert.equal(card.find(".poster").attr("href"), "/assets/films/" + name + suffix + ".mp4");
            const vtt = artifacts.get("assets/films/" + name + "-" + locale + ".vtt");
            assert.equal(vtt.match(/ --> /g).length, 6);
            assert(vtt.includes("00:00:20.000 --> 00:00:24.000"));
            const passages = card.find(".story [data-start]");
            assert.equal(passages.length, 6);
            const starts = [...vtt.matchAll(/^00:00:([0-9.]+) -->/gm)].map(match => Number(match[1]));
            assert.deepEqual(passages.map((_, el) => Number($(el).attr("data-start"))).get(), starts);
            for (const [i, line] of contract.subtitles[locale][name].entries()) {
                assert.equal(passages.eq(i).text(), line);
                assert(vtt.includes(line));
                assert(card.find(".story").text().includes(line));
            }
            assert(new URL(card.find(".link").attr("href")).searchParams.get("body").includes(app.name));
        }
        assert.equal($("video[src], video source, video[autoplay]").length, 0);
    }
});

test("each fictional example has two localized choices and a product-specific outcome", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [locale, route] of Object.entries(localeRoutes)) {
        const $ = load(pages.get(route.slice(1) + "index.html"));
        for (const name of ["taveni", "odalio"]) {
            const trigger = $("#" + name + " .example");
            const dialog = $("#" + trigger.attr("data-for") + "-case");
            assert(dialog.is("dialog"));
            assert.equal(dialog.find("small").text(), contract.translations[locale].sample);
            assert.equal(dialog.find("input[type=radio]").length, 2);
            assert.equal(dialog.find("input[checked]").length, 1);
            const answers = dialog.find("[aria-live=polite] .answer").toArray();
            assert.equal(answers.length, 2);
            assert.notEqual($(answers[0]).text(), $(answers[1]).text());
            assert.equal(dialog.find(".link").attr("href"), $("#" + name + " .link").attr("href"));
        }
    }
});

test("the philosophy links each product to its own example and identifies synthetic narration", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [locale, route] of Object.entries(localeRoutes)) {
        const $ = load(pages.get(route.slice(1) + "index.html"));
        const dict = contract.translations[locale];
        assert.equal($("#studio #philosophy").text(), dict.studio);
        assert.equal($("#studio .etymology p").text(), dict.meaning);
        assert.equal($("#cinema").attr("aria-describedby"), "film-info");
        assert.equal($("#film-info").text(), dict.fiction);
        for (const name of ["taveni", "odalio"]) {
            assert.equal($('#studio button[data-for="' + name + '"]').length, 1);
            assert.equal($("#" + name + "-case").length, 1);
            const vtt = pages.get("assets/films/" + name + "-" + locale + ".vtt");
            const ranges = vtt.split("\n").filter(l => l.includes(" --> ")).map(l => l.split(" --> "));
            assert.equal(ranges[0][0], "00:00:00.000");
            for (const [i, [start, end]] of ranges.entries()) {
                assert(start < end);
                if (i) assert.equal(start, ranges[i-1][1]);
            }
        }
    }
});

test("the two interface comparisons are localized and usable without scripts", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [locale, route] of Object.entries(localeRoutes)) {
        const $ = load(pages.get(route.slice(1) + "index.html"));
        for (const name of ["taveni", "odalio"]) {
            const panel = $("#" + name + "-preview");
            assert(panel.find("legend").text().includes(name === "taveni" ? "Taveni" : "Odalio"));
            assert.equal(panel.find('input[type="radio"][aria-controls="' + name + '-images"]').length, 2);
            assert.equal(panel.find("input[checked]").length, 1);
            const shots = panel.find("img");
            assert.equal(shots.length, 2);
            const files = name === "taveni" ? ["empty", "saved"] : ["sun", "rain"];
            shots.each((i, el) => {
                const stem = name === "odalio" && locale === "fr" ? name : name + "-" + locale;
                const src = "/assets/screens/" + stem + "-" + files[i] + ".webp";
                assert.equal($(el).attr("src"), src);
                assert($(el).attr("alt").trim());
                assert.equal($(el).attr("loading"), "lazy");
                assert(readFileSync(resolve(repoRoot, src.slice(1))).length < 24576);
            });
        }
    }
});

test("the film picker offers both products and defers the portrait streams", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [locale, route] of Object.entries(localeRoutes)) {
        const $ = load(pages.get(route.slice(1) + "index.html"));
        const picker = $("#" + $(".reel").attr("aria-controls"));
        assert.equal(picker.find("[data-film]").length, 2);
        assert.equal(picker.find("video,source").length, 0);
        for (const name of ["taveni", "odalio"]) {
            const cover = picker.find('[data-film="' + name + '"]');
            const poster = $("#" + name + " .poster");
            assert.equal(cover.find("strong").text(), poster.find("strong").text());
            assert.equal(cover.find("img").attr("loading"), "lazy");
            const file = name + (locale === "fr" ? "" : "-" + locale) + "-portrait.mp4";
            assert.equal(poster.attr("data-portrait"), "/assets/films/" + file);
            assert.equal($('[src$="' + file + '"]').length, 0);
        }
    }
});

test("every film link matches its translated transcript and cue time", () => {
    for (const language of Object.keys(localeRoutes)) {
        const $ = load(renderLocalizedPage(language, sourceHtml, contract));
        for (const product of ["taveni", "odalio"]) {
            const rows = load($("#" + product + " template").html());
            assert.equal(rows("li").length, 6);
            rows("li").each((index, row) => {
                const link = rows(row).find("a");
                const cue = rows(row).find("button");
                const hash = "#film-" + product + "-" + (index + 1);
                const transcript = $(hash);
                assert.equal(link.attr("href"), hash);
                assert.equal(transcript.length, 1);
                assert.equal(cue.find("b").text(), transcript.text());
                assert.equal(cue.attr("value"), transcript.attr("data-start"));
                assert.equal(link.attr("aria-label"),
                    contract.translations[language].cueCopy + " · " + cue.find("span").text());
            });
        }
        assert.equal($("#screen").attr("preload"), "none");
        assert.equal($("#screen[src], #screen[autoplay]").length, 0);
    }
});

test("the three longer films have transcripts and four matching caption tracks, with no automatic playback", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [locale, route] of Object.entries(localeRoutes)) {
        const home = load(pages.get(route.slice(1) + "index.html"));
        assert.equal(home("#films .full-films a").length, 3);
        for (const [path, film] of [["", "manifeste"], ["taveni/", "memoire"], ["odalio/", "voyage"]]) {
            const $ = load(pages.get(route.slice(1) + path + "index.html"));
            const suffix = locale === "fr" ? "" : "-" + locale;
            const href = "/assets/films/" + film + suffix + ".mp4";
            assert.equal($("#feature").attr("href"), href);
            assert(readFileSync(resolve(repoRoot, href.slice(1))).length < 13_000_000);
            assert.equal($("video[src], video source, video[autoplay]").length, 0);
            assert.equal($("#long[preload=none] track").length, 4);
            assert.equal($("#long track[default]").attr("srclang"), locale);
            const vtt = pages.get($("#long track[default]").attr("src").slice(1));
            const speech = vtt.trim().split("\n\n").slice(1).map(block => block.split("\n")[1]);
            assert(speech.length >= 15);
            const paragraphs = $(".feature details section div").toArray().map(node => $(node).text());
            assert.equal(paragraphs.join(locale === "zh" ? "" : " "), speech.join(locale === "zh" ? "" : " "));
            const jumps = $("#theater nav button").toArray().map(node => +$(node).attr("value"));
            assert.equal(jumps.length, 4);
            assert.deepEqual(jumps, $(".feature details button").toArray().map(node => +$(node).attr("value")));
            assert.equal(jumps[0], 0);
            for (const seconds of jumps.slice(1)) {
                assert(vtt.includes(new Date(seconds * 1000).toISOString().slice(11, 23) + " -->"));
            }
            assert($("#feature").attr("aria-label").startsWith($("#feature span").text().replace(/1:\d+$/, "")));
            assert($(".brand").attr("aria-label").includes("Hylé Labs"));
            assert($("#locale summary").attr("aria-label").includes($("#locale summary span").text()));
        }
    }
});

test("Odalio uses the matching localized itinerary in all three stages", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [locale, route] of Object.entries(localeRoutes)) {
        const $ = load(pages.get(route.slice(1) + "odalio/index.html"));
        const stem = locale === "fr" ? "odalio" : "odalio-" + locale;
        assert.deepEqual($(".moment img").toArray().map(node => $(node).attr("src")),
            ["sun", "sun", "rain"].map(scene => `/assets/screens/${stem}-${scene}.webp`));
        if (locale !== "fr") {
            assert.doesNotMatch($("#moment1 img").attr("alt"), /French|en francés|法语/);
        }
    }
});

test("home and product pages show the same VAT number in legal notices and organization metadata", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [language, route] of Object.entries(localeRoutes)) {
        for (const section of ["", "taveni/", "odalio/"]) {
            const file = route.slice(1) + section + "index.html";
            const $ = load(pages.get(file));
            const legal = $("#legal").text();
            assert.match(legal, /SIREN 101 857 431 · RCS Lyon/, file);
            assert.deepEqual(legal.match(/FR\d{11}/g), ["FR92101857431"], file);
            assert(legal.includes(contract.translations[language].vatLabel + " FR92101857431"), file);
            const graph = JSON.parse($('script[type="application/ld+json"]').text())["@graph"];
            const organization = graph.find(item => item["@type"] === "Organization");
            assert.equal(organization.identifier.value, "101857431", file);
            assert.equal(organization.vatID, "FR92101857431", file);
        }
    }
});

test("product navigation, canonical URLs, language switches and examples maintain context", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const route of Object.values(localeRoutes)) {
        const home = load(pages.get(route.slice(1) + "index.html"));
        for (const name of ["taveni", "odalio"]) {
            const path = route + name + "/";
            const $ = load(pages.get(path.slice(1) + "index.html"));
            assert.equal(home("#" + name + " .read-product").attr("href"), path);
            assert.equal(home('#films a[href="' + path + '"]').length, 1);
            assert.equal($('link[rel=canonical]').attr("href"), siteOrigin + path);
            assert.equal($(".brand").attr("href"), route);
            assert.equal($("#scenario input[type=radio]").length, 3);
            assert.equal($("#scenario .moment").length, 3);
            assert.equal($("#scenario input[checked]").length, 1);
            assert.equal($("h1").length, 1);
            assert(pages.get("sitemap.xml").includes("<loc>" + siteOrigin + path + "</loc>"));
            for (const [language, other] of Object.entries(localeRoutes)) {
                assert.equal($('.language-button[data-lang="' + language + '"]').attr("href"), other + name + "/");
            }
            const ids = $("[id]").toArray().map(node => node.attribs.id);
            assert.equal(ids.length, new Set(ids).size);
            $('a[href^="#"]').each((_, n) => assert.equal($(n.attribs.href).length, 1));
        }
    }
});

test("Taveni uses a single wordmark with the check as its v in every locale", () => {
    for (const [file, html] of generateLocalizedArtifacts(repoRoot)) {
        if (!file.endsWith("index.html") || file.endsWith("compagnon/index.html")) continue;
        const $ = load(html);
        assert.equal($("#taveni-wordmark").length, 1, file);
        assert.equal($("#taveni-wordmark path").length, 2, file);
        assert.equal($("#taveni-wordmark path").last().attr("d"), "m1098 235h166l104 302 180-522h179l-299 706h-124z");
        for (const selector of [".catalog", ...($(".opening").length
            ? ($(".taveni").length ? [".opening h1"] : [])
            : ["#taveni h3", ".signature", ".byline", ".full-films", "#taveni-case .bar"])]) {
            const logo = $(selector).find("svg.taveni-logo");
            assert.equal(logo.length, 1, file + " " + selector);
            assert.equal(logo.attr("aria-hidden"), "true");
            assert.equal(logo.find("use").attr("href"), "#taveni-wordmark");
            assert.equal(logo.next(".taveni-label").text(), "Taveni");
        }
    }
});

test("Odalio has four canonical pages, with old links retaining their locale, query and fragment", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    for (const [locale, root] of Object.entries(localeRoutes)) {
        const path = root + "odalio/";
        const old = load(pages.get(root.slice(1) + "compagnon/index.html"));
        const page = load(pages.get(path.slice(1) + "index.html"));
        assert.equal(page("html").attr("lang"), contract.supportedLanguages[locale].htmlLang);
        assert.equal(page('link[rel="canonical"]').attr("href"), siteOrigin + path);
        assert.match(page("h1").text(), /Odalio/);
        assert.doesNotMatch(page("html").html(), /compagnon|undefined/i);
        assert.equal(old('link[rel="canonical"]').attr("href"), siteOrigin + path);
        assert.equal(old("a").attr("href"), path);
        assert.match(old("noscript").html(), new RegExp("url=" + path));
        let target;
        vm.runInNewContext(old("script").text(), {
            location: { search: "?ref=share", hash: "#scenario", replace: url => { target = url; } }
        });
        assert.equal(target, path + "?ref=share#scenario");
    }
    assert.doesNotMatch(pages.get("sitemap.xml"), /compagnon/);
    for (const [path, content] of pages) {
        if (/\.(html|vtt)$/.test(path)) assert.doesNotMatch(content, /Compagnon/, path);
    }
});

test("every film preview matches its audio language and player format before play", () => {
    const pages = generateLocalizedArtifacts(repoRoot);
    const voices = { fr: "Français", en: "English", es: "Español", zh: "普通话" };
    const seen = new Set();
    function checkCover(src, movie) {
        assert.equal(src, movie.replace(/\.mp4$/, "-cover.webp"));
        const image = readFileSync(resolve(repoRoot, src.slice(1)));
        assert.equal(image.toString("ascii", 8, 12), "WEBP");
        assert(image.length < 150_000);
        seen.add(src);
    }
    for (const [locale, route] of Object.entries(localeRoutes)) {
        for (const path of ["", "taveni/", "odalio/"]) {
            const $ = load(pages.get(route.slice(1) + path + "index.html"));
            checkCover($("#feature img").attr("src"), $("#feature").attr("href"));
            const voice = $(".feature figcaption small").text();
            assert.equal($("#theater .bar small").text(), voice);
            assert(voice.toLowerCase().includes(voices[locale].toLowerCase()));
            if (path) continue;
            for (const name of ["taveni", "odalio"]) {
                const card = $("#" + name + " .poster");
                assert.equal(card.find(".spoken").text(), voices[locale]);
                assert.equal($(`[data-film="${name}"] .spoken`).text(), voices[locale]);
                checkCover(card.attr("data-cover"), card.attr("href"));
                checkCover(card.attr("data-portrait-cover"), card.attr("data-portrait"));
            }
        }
    }
    assert.equal(seen.size, 28);
});
