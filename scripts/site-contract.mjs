import { copy, meta, captions } from "../assets/i18n.js";

const supportedLanguages = {
    fr: { htmlLang: "fr", ogLocale: "fr_FR" },
    en: { htmlLang: "en", ogLocale: "en_US" },
    es: { htmlLang: "es", ogLocale: "es_ES" },
    zh: { htmlLang: "zh-Hans", ogLocale: "zh_CN" }
};
const attributes = {
    cueCopy: "data-label", linkCopied: "data-ok",
    tBeforeAlt: "alt", tAfterAlt: "alt", cBeforeAlt: "alt", cAfterAlt: "alt",
    copyEmail: "aria-label", copied: "data-ok", copyManual: "data-fallback",
    theme: "aria-label", language: "aria-label", menu: "aria-label", home: "aria-label",
    motion: "data-play", pause: "data-pause", close: "aria-label", back: "aria-label"
};

export function loadSiteContract() {
    const translations = {}, pageMeta = {}, subtitles = {};
    for (const [index, lang] of Object.keys(supportedLanguages).entries()) {
        const dict = Object.fromEntries(Object.entries(copy).map(([key, row]) => [key, row[index]]));
        dict.home = "Hylé Labs · " + dict.home;
        dict.language = dict.locale + " · " + dict.language;
        const [title, description, ogImageAlt, greeting] = meta[index];
        pageMeta[lang] = {
            title, description, ogTitle: title, ogDescription: description, ogImageAlt,
            ogImage: 'assets/og-' + lang + '.png', schemaDescription: dict.tBody
        };
        subtitles[lang] = {};
        for (const product of ["taveni", "compagnon"]) {
            const lines = captions[product].map(row => row[index]);
            if (lines.some(text => !text)) throw new Error("Missing captions for " + lang);
            subtitles[lang][product] = lines;
            dict[product + "Story"] = lines.join(" ");
        }
        for (const name of ["Taveni", "Compagnon", "Hylé Labs"]) {
            const subject = name === "Taveni" ? dict.tMail : name === "Compagnon" ? dict.cMail : name;
            const body = greeting + " " + name + (lang === "zh" ? "。" : ".");
            dict[name.split(" ")[0] + "Link"] = "mailto:contact@hyle-labs.net?subject=" + encodeURIComponent(subject) +
                "&body=" + encodeURIComponent(body);
        }
        translations[lang] = dict;
    }
    const bindings = Object.keys(translations.fr).map(key => {
        const attr = key.endsWith("Link") ? "href" : attributes[key];
        const type = attr ? "attr:" + attr : ["hero.title", "intro"].includes(key) ? "html" : "text";
        return [key, '[data-i18n~="' + key + '"]', type];
    });
    return { supportedLanguages, translations, pageMeta, bindings, subtitles,
        i18nSource: JSON.stringify({copy, meta, captions}) };
}
