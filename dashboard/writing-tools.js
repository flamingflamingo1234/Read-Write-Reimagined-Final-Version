(() => {
  const stopWords = new Set(
    "the a an and or but if so to of in on for with as at by from is are was were be been being it this that these those he she they we you i my your our their its".split(" "),
  );
  const contextSuggestions = [
    ["i want to", ["learn", "read", "write"]],
    ["i need to", ["understand", "finish", "check"]],
    ["i am", ["reading", "writing", "learning"]],
    ["the main", ["idea", "reason", "point"]],
    ["for example", ["the", "one", "another"]],
    ["this shows", ["that", "how", "why"]],
    ["because", ["it", "they", "we"]],
    ["in the", ["text", "passage", "story"]],
    ["the", ["main", "first", "next"]],
    ["i", ["think", "want", "need"]],
  ];

  function preserveCase(source, replacement) {
    if (source === source.toUpperCase()) return replacement.toUpperCase();
    if (source[0] === source[0].toUpperCase()) {
      return replacement[0].toUpperCase() + replacement.slice(1);
    }
    return replacement;
  }

  function simplify(text) {
    const replacements = [
      [/\bat this point in time\b/gi, "now"],
      [/\bin the event that\b/gi, "if"],
      [/\bdue to the fact that\b/gi, "because"],
      [/\bin order to\b/gi, "to"],
      [/\bhas the ability to\b/gi, "can"],
      [/\bis able to\b/gi, "can"],
      [/\bmake an attempt to\b/gi, "try to"],
      [/\ba large number of\b/gi, "many"],
      [/\bin the near future\b/gi, "soon"],
      [/\bprior to\b/gi, "before"],
      [/\butilize\b/gi, "use"],
      [/\bcommence\b/gi, "begin"],
      [/\bterminate\b/gi, "end"],
      [/\bapproximately\b/gi, "about"],
      [/\bdemonstrate\b/gi, "show"],
      [/\bindividuals\b/gi, "people"],
      [/\bsubsequently\b/gi, "later"],
      [/\bpurchase\b/gi, "buy"],
      [/\bassist\b/gi, "help"],
      [/\brequire\b/gi, "need"],
      [/\badditional\b/gi, "more"],
    ];
    const result = replacements.reduce(
      (result, [pattern, replacement]) => result.replace(pattern, (match) => preserveCase(match, replacement)),
      text,
    );
    return result.replace(/;\s+([a-z])/g, (_match, firstLetter) => `. ${firstLetter.toUpperCase()}`);
  }

  function keySentences(text) {
    const normalized = text.replace(/\s+/g, " ").trim();
    if (!normalized) return [];
    const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [normalized];
    const frequencies = new Map();
    for (const word of normalized.toLowerCase().match(/[a-z0-9']+/g) || []) {
      if (!stopWords.has(word) && word.length > 2) {
        frequencies.set(word, (frequencies.get(word) || 0) + 1);
      }
    }
    if (sentences.length <= 2) {
      return sentences.map((sentence) => ({
        sentence: sentence.trim(),
        reason: "One of the few sentences in this passage.",
      }));
    }

    const ranked = sentences.map((sentence, index) => {
      const words = sentence.toLowerCase().match(/[a-z0-9']+/g) || [];
      const contentWords = [...new Set(words.filter((word) => !stopWords.has(word) && word.length > 2))];
      const recurring = contentWords
        .filter((word) => frequencies.get(word) > 1)
        .sort((a, b) => frequencies.get(b) - frequencies.get(a))
        .slice(0, 3);
      const termScore = words.reduce((sum, word) => sum + (frequencies.get(word) || 0), 0) /
        Math.sqrt(Math.max(words.length, 1));
      const positionScore = index === 0 ? 0.35 : index === sentences.length - 1 ? 0.2 : 0;
      return {
        sentence: sentence.trim(),
        index,
        score: termScore + positionScore,
        reason: recurring.length
          ? `Contains recurring passage terms: ${recurring.join(", ")}.`
          : index === 0
            ? "Appears at the beginning of the passage."
            : "Ranks highly in the local passage-word estimate.",
      };
    });
    return ranked
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.min(3, sentences.length))
      .sort((a, b) => a.index - b.index)
      .map(({ sentence, reason }) => ({ sentence, reason }));
  }

  function predict(text) {
    const lexicon = [
      "about", "after", "again", "another", "because", "before", "between", "different",
      "example", "important", "information", "interesting", "learning", "meaning", "people",
      "question", "reading", "reason", "sentence", "something", "student", "their", "there",
      "they", "through", "understand", "useful", "which", "writing",
    ];
    const trimmed = String(text).trimEnd();
    const lower = trimmed.toLowerCase().replace(/[.!?,:;]+$/, "");
    for (const [phrase, options] of contextSuggestions) {
      if (lower === phrase || lower.endsWith(` ${phrase}`)) return options;
    }
    const partial = /\s$/.test(String(text)) ? "" : trimmed.match(/[\p{L}'’-]+$/u)?.[0] || "";
    if (partial.length >= 2) {
      return lexicon
        .filter((word) => word.startsWith(partial.toLowerCase()) && word.toLowerCase() !== partial.toLowerCase())
        .slice(0, 3);
    }
    return [];
  }

  function predictionKind(text) {
    const lower = String(text).trimEnd().toLowerCase().replace(/[.!?,:;]+$/, "");
    return contextSuggestions.some(([phrase]) => lower === phrase || lower.endsWith(` ${phrase}`))
      ? "next-word"
      : "completion";
  }

  function check(text) {
    const issues = [];
    const add = (start, end, replacement, explanation, category) => {
      const original = text.slice(start, end);
      if (original === replacement) return;
      issues.push({
        id: `${start}:${end}:${replacement}`,
        start,
        end,
        original,
        replacement,
        explanation,
        category,
      });
    };
    const knownTypos = {
      teh: "the",
      recieve: "receive",
      definately: "definitely",
      seperate: "separate",
      occured: "occurred",
      untill: "until",
      accomodate: "accommodate",
      embarass: "embarrass",
      wierd: "weird",
      becuase: "because",
      thier: "their",
      alot: "a lot",
    };

    for (const [misspelling, correction] of Object.entries(knownTypos)) {
      const pattern = new RegExp(`\\b${misspelling}\\b`, "gi");
      for (const match of text.matchAll(pattern)) {
        add(match.index, match.index + match[0].length, preserveCase(match[0], correction), "This is a common spelling mistake.", "Spelling");
      }
    }
    for (const match of text.matchAll(/\b(\w+)\s+\1\b/gi)) {
      add(match.index, match.index + match[0].length, match[1], "The same word appears twice in a row.", "Repeated word");
    }
    for (const match of text.matchAll(/\b(could|should|would|might|must) of\b/gi)) {
      const corrected = `${match[1]} have`;
      add(match.index, match.index + match[0].length, preserveCase(match[0], corrected), "Use “have” after this modal verb, not “of.”", "Grammar");
    }
    for (const match of text.matchAll(/\byour (welcome|right|going|coming)\b/gi)) {
      add(match.index, match.index + match[0].length, preserveCase(match[0], `you're ${match[1]}`), "Use “you're” when you mean “you are.”", "Confused words");
    }
    for (const match of text.matchAll(/\b(their|there) (going|coming|waiting)\b/gi)) {
      add(match.index, match.index + match[0].length, preserveCase(match[0], `they're ${match[2]}`), "Use “they're” when you mean “they are.”", "Confused words");
    }
    for (const match of text.matchAll(/\b(a)\s+(apple|answer|animal|idea|office|engine|example)\b/gi)) {
      add(match.index, match.index + match[0].length, preserveCase(match[0], `an ${match[2]}`), "Use “an” before this vowel sound.", "Grammar");
    }
    for (const match of text.matchAll(/\b(an)\s+(user|university|uniform|useful|one)\b/gi)) {
      add(match.index, match.index + match[0].length, preserveCase(match[0], `a ${match[2]}`), "Use “a” before this consonant sound.", "Grammar");
    }
    for (const match of text.matchAll(/\b(i)\b/g)) {
      add(match.index, match.index + 1, "I", "The pronoun “I” is capitalized.", "Capitalization");
    }
    for (const match of text.matchAll(/(^|[.!?]\s+)([a-z])/g)) {
      const start = match.index + match[1].length;
      add(start, start + 1, match[2].toUpperCase(), "Capitalize the first letter of a sentence.", "Capitalization");
    }
    for (const match of text.matchAll(/\s+([,.;!?])/g)) {
      add(match.index, match.index + match[0].length, match[1], "Remove the space before this punctuation mark.", "Punctuation");
    }
    const lastNonSpace = text.search(/\s*$/);
    if (text.trim() && !/[.!?]["')\]]?$/.test(text.trim())) {
      add(lastNonSpace, text.length, ".", "Add end punctuation to the final sentence.", "Punctuation");
    }

    const seen = new Set();
    return issues
      .sort((a, b) => a.start - b.start || a.end - b.end)
      .filter((issue) => {
        if (seen.has(issue.id)) return false;
        seen.add(issue.id);
        return true;
      });
  }

  globalThis.ReadWriteWritingTools = { simplify, keySentences, predict, predictionKind, check };
})();
