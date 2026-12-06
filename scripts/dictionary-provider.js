(() => {
  const DEFINITION_LANGUAGE_NOTE = "The selector chooses the word language. Definitions are generally in English, even for non-English words. They are shown as supplied by the source, not translated by the extension.";
  const LANGUAGES = Object.freeze({
    en: {
      label: "English",
      providerName: "Free Dictionary API",
      providerUrl: "https://dictionaryapi.dev/",
      corpusName: "Wiktionary",
      corpusUrl: "https://en.wiktionary.org/",
      endpoint: "https://api.dictionaryapi.dev/api/v2/entries/en/",
    },
    ar: { label: "Arabic", ...wiktionarySource() },
    de: { label: "German", ...wiktionarySource() },
    es: { label: "Spanish", ...wiktionarySource() },
    fr: { label: "French", ...wiktionarySource() },
    id: { label: "Indonesian", ...wiktionarySource() },
    it: { label: "Italian", ...wiktionarySource() },
    ja: { label: "Japanese", ...wiktionarySource() },
    nl: { label: "Dutch", ...wiktionarySource() },
    pt: { label: "Portuguese", ...wiktionarySource() },
    ru: { label: "Russian", ...wiktionarySource() },
    zh: { label: "Chinese", ...wiktionarySource() },
  });

  function wiktionarySource() {
    return {
      providerName: "Wiktionary REST API",
      providerUrl: "https://www.mediawiki.org/wiki/Wikimedia_REST_API",
      corpusName: "English Wiktionary",
      corpusUrl: "https://en.wiktionary.org/",
      endpoint: "https://en.wiktionary.org/api/rest_v1/page/definition/",
    };
  }

  function getLanguage(languageCode) {
    return LANGUAGES[String(languageCode || "").toLowerCase()] || null;
  }

  function normalizeWord(value) {
    const word = String(value || "").trim()
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (!word) throw new Error("Select or enter one word to look it up.");
    if (word.length > 80 || !/^[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*$/u.test(word)) {
      throw new Error("Enter a single word without spaces, then try again.");
    }
    return word;
  }

  // Only source-linked lookups may use this validator, never ordinary input.
  function validateBaseForm(value) {
    if (typeof value !== "string" || value.length > 80
        || !/^[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*(?: [\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*){0,3}$/u.test(value)) {
      throw new Error("That source-linked base form is not supported. Look up the original word again.");
    }
    return value;
  }

  function sourceTarget(fragment, languageCode) {
    // Accept a single link with its own language or a single language wrapper.
    // Never borrow a language attribute from a sibling link or unrelated text.
    const wrapper = fragment.trim().match(/^<(i|b|span)\s+([^>]+)>\s*(<a\s+[^>]+>[^<>]*<\/a>)\s*<\/\1>$/i);
    const anchor = (wrapper ? wrapper[3] : fragment.trim()).match(/^<a\s+([^>]+)>[^<>]*<\/a>$/i);
    if (!anchor) return null;
    const attributes = (html) => {
      const result = new Map();
      let end = 0;
      for (const match of html.matchAll(/([^\s=/>]+)\s*=\s*(["'])(.*?)\2/g)) {
        if (html.slice(end, match.index).trim()) return null;
        const name = match[1].toLowerCase();
        if (result.has(name)) return null;
        result.set(name, match[3]);
        end = match.index + match[0].length;
        if (end < html.length && !/\s/.test(html[end])) return null;
      }
      return html.slice(end).trim() ? null : result;
    };
    const wrapperAttributes = wrapper ? attributes(wrapper[2]) : new Map();
    const anchorAttributes = attributes(anchor[1]);
    if (!wrapperAttributes || !anchorAttributes) return null;
    const wrapperLang = wrapperAttributes.get("lang");
    const anchorLang = anchorAttributes.get("lang");
    if ((wrapperLang || anchorLang) !== languageCode
        || (anchorLang && anchorLang !== languageCode)) return null;
    const href = anchorAttributes.get("href");
    if (!href?.startsWith("/wiki/")) return null;
    try {
      const title = href.slice(6)
        .replace(/&(?:apos|#39|#x27);/gi, "'").replace(/&amp;/g, "&").split("#")[0];
      return validateBaseForm(decodeURIComponent(title).replace(/_/g, " "));
    } catch { return null; }
  }

  function formatEntry(entries, requestedWord) {
    if (!Array.isArray(entries)) return null;
    const entry = entries.find((item) => Array.isArray(item.meanings));
    if (!entry) return null;
    const definitions = [];
    for (const meaning of entry.meanings) {
      for (const item of meaning.definitions || []) {
        const definition = String(item.definition || "").trim();
        if (!definition) continue;
        definitions.push({
          partOfSpeech: String(meaning.partOfSpeech || "").trim(),
          definition,
          example: String(item.example || "").trim(),
        });
        if (definitions.length >= 10) break;
      }
      if (definitions.length >= 10) break;
    }
    if (!definitions.length) return null;
    return {
      word: String(entry.word || requestedWord),
      phonetic: String(entry.phonetic || entry.phonetics?.find((item) => item.text)?.text || ""),
      definitions,
    };
  }

  function formatWiktionaryEntry(entriesByLanguage, languageCode, requestedWord) {
    const entries = entriesByLanguage?.[languageCode];
    if (!Array.isArray(entries)) return null;
    const definitions = [];
    for (const entry of entries) {
      for (const item of entry.definitions || []) {
        const definition = String(item.definition || "").trim();
        if (!definition) continue;
        const parsedExample = item.parsedExamples?.find((example) => example.example)?.example;
        const example = Array.isArray(item.examples) ? item.examples[0] : "";
        definitions.push({
          partOfSpeech: String(entry.partOfSpeech || "").trim(),
          definition,
          example: String(parsedExample || example || "").trim(),
        });
        if (definitions.length >= 10) break;
      }
      if (definitions.length >= 10) break;
    }
    if (!definitions.length) return null;
    const baseForms = getBaseForms(entriesByLanguage, languageCode, requestedWord);
    return {
      word: String(requestedWord), phonetic: "", definitions,
      ...(baseForms.length ? { baseForms } : {}),
    };
  }

  // Trust explicit source markup, never suffix guesses: "chats" is not
  // necessarily French, and an ordinary related-word link is not an inflection.
  function getBaseForms(entriesByLanguage, languageCode, requestedWord) {
    if (!getLanguage(languageCode)) return [];
    const forms = new Set();
    const entries = entriesByLanguage?.[languageCode];
    if (!Array.isArray(entries)) return [];
    for (const entry of entries) {
      for (const item of entry.definitions || []) {
        const html = String(item.definition || "");
        if (!/\sclass=["'](?:[^"']*\s)?form-of-definition(?:\s[^"']*)?["']/i.test(html)) continue;
        // Wiktionary uses the same wrapper for spelling variants and synonyms.
        // Those are not evidence that this word is an inflected form.
        const label = html.split(/<span\b[^>]*\sclass=["'](?:[^"']*\s)?form-of-definition-link(?:\s[^"']*)?["']/i)[0]
          .replace(/<[^>]*>/g, " ");
        if (!/\b(?:plural|singular|inflection|conjugation|participle|gerund|past|present|future|imperative|indicative|subjunctive|comparative|superlative|feminine|masculine|neuter|genitive|accusative|dative|nominative|vocative|instrumental|locative)\b/i.test(label)) continue;
        const links = html.matchAll(/<span\b[^>]*\sclass=["'](?:[^"']*\s)?form-of-definition-link(?:\s[^"']*)?["'][^>]*>([\s\S]*?)<\/span>/gi);
        for (const [, fragment] of links) {
          const target = sourceTarget(fragment, languageCode);
          if (target && target.toLocaleLowerCase() !== String(requestedWord).toLocaleLowerCase()) forms.add(target);
          if (forms.size >= 3) return [...forms];
        }
      }
    }
    return [...forms];
  }

  globalThis.ReadWriteDictionaryProvider = {
    DEFINITION_LANGUAGE_NOTE,
    LANGUAGES,
    getLanguage,
    normalizeWord,
    validateBaseForm,
    formatEntry,
    formatWiktionaryEntry,
    getBaseForms,
    wiktionarySource,
  };
})();
