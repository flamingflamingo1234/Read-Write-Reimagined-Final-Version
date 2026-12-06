// Maintenance-only contract probe. Importing this file never makes requests.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sandbox = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "dictionary-provider.js"), "utf8"), sandbox);
const provider = sandbox.ReadWriteDictionaryProvider;

// Deliberately independent of recorded responses: never refresh fixtures here.
const PROBES = Object.freeze({
  en: "hello", // English also uses Wiktionary for source-backed fallback lookups.
  ar: "كتاب",
  de: "hallo",
  es: "hola",
  fr: "bonjour",
  id: "terima",
  it: "ciao",
  ja: "猫",
  nl: "hallo",
  pt: "olá",
  ru: "кошка",
  zh: "你好",
});

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.trim().length > 0;

function validateContract(payload, language) {
  const issues = [];
  if (!isObject(payload)) return ["SHAPE: response must be a language-keyed object"];
  if (!Object.hasOwn(payload, language)) {
    return [`COVERAGE: missing language key "${language}"; available keys: ${Object.keys(payload).join(", ") || "(none)"}`];
  }
  const entries = payload[language];
  if (!Array.isArray(entries)) return [`SHAPE: ${language} must be an array of entries`];
  if (!entries.length) return [`COVERAGE: ${language} contains no entries`];
  entries.forEach((entry, index) => {
    const location = `${language}[${index}]`;
    if (!isObject(entry)) {
      issues.push(`SHAPE: ${location} must be an entry object`);
      return;
    }
    if (!isText(entry.partOfSpeech)) issues.push(`SHAPE: ${location}.partOfSpeech must be a nonempty string`);
    if (!Array.isArray(entry.definitions)) {
      issues.push(`SHAPE: ${location}.definitions must be an array`);
      return;
    }
    if (!entry.definitions.length) issues.push(`COVERAGE: ${location}.definitions is empty`);
    entry.definitions.forEach((definition, sense) => {
      const field = `${location}.definitions[${sense}]`;
      if (!isObject(definition)) {
        issues.push(`SHAPE: ${field} must be a definition object`);
        return;
      }
      if (typeof definition.definition !== "string") {
        issues.push(`SHAPE: ${field}.definition must be a string`);
      } else if (!definition.definition.trim()) {
        issues.push(`COVERAGE: ${field}.definition is empty`);
      }
      if (Object.hasOwn(definition, "examples") && (
        !Array.isArray(definition.examples) || !definition.examples.every((example) => typeof example === "string")
      )) issues.push(`SHAPE: ${field}.examples must be an array of strings when present`);
      if (Object.hasOwn(definition, "parsedExamples") && (
        !Array.isArray(definition.parsedExamples) ||
        !definition.parsedExamples.every((example) => isObject(example) && isText(example.example))
      )) issues.push(`SHAPE: ${field}.parsedExamples must contain objects with nonempty example strings when present`);
    });
  });
  return issues;
}

async function runChecks({ fetchImpl = globalThis.fetch, log = console.log, timeoutMs = 8000 } = {}) {
  const languages = Object.keys(provider.LANGUAGES);
  const missingProbes = languages.filter((language) => !isText(PROBES[language]));
  const staleProbes = Object.keys(PROBES).filter((language) => !languages.includes(language));
  if (missingProbes.length || staleProbes.length) {
    log(`CONFIG: representative word required for every supported code; missing: ${missingProbes.join(", ") || "(none)"}; unsupported: ${staleProbes.join(", ") || "(none)"}`);
    return { checked: 0, failed: 1 };
  }

  let failed = 0;
  log("Live Wiktionary contract check (network required; no fixtures will be written).");
  for (const language of languages) {
    const word = PROBES[language];
    const url = `${provider.wiktionarySource().endpoint}${encodeURIComponent(word)}`;
    const signal = AbortSignal.timeout(timeoutMs);
    let issues;
    try {
      const response = await fetchImpl(url, {
        method: "GET",
        signal,
        headers: {
          Accept: "application/json",
          "User-Agent": "ReadWrite-Dictionary-Contract-Check/1.0",
        },
      });
      if (!response.ok) {
        issues = [`HTTP: ${response.status}${response.status === 404 ? " (entry missing or unavailable)" : ""}`];
      } else {
        let payload;
        try {
          payload = await response.json();
        } catch (error) {
          if (signal.aborted) throw error;
          issues = ["JSON: response could not be decoded as JSON"];
        }
        if (!issues) {
          issues = validateContract(payload, language);
          if (!issues.length && !provider.formatWiktionaryEntry(payload, language, word)?.definitions.length) {
            issues.push("PARSER: provider returned no usable selected-language definitions");
          }
        }
      }
    } catch (error) {
      issues = [signal.aborted
        ? `TIMEOUT: request exceeded ${timeoutMs}ms`
        : `NETWORK: ${error.message}`];
    }
    if (issues.length) {
      failed += 1;
      log(`FAIL ${language} "${word}" — ${url}\n  ${issues.join("\n  ")}`);
    } else {
      log(`PASS ${language} "${word}"`);
    }
  }
  log(`Live contract result: ${languages.length - failed}/${languages.length} passed; ${failed} failed.`);
  if (failed) log("Investigate coverage, outages, and upstream schema changes; do not silently refresh snapshots to make this pass.");
  return { checked: languages.length, failed };
}

if (require.main === module) {
  if (process.argv.length !== 3 || process.argv[2] !== "--live") {
    console.error("No requests made. Opt in with: pnpm test:dictionary:live");
    process.exitCode = 2;
  } else {
    runChecks().then(({ failed }) => {
      process.exitCode = failed ? 1 : 0;
    }).catch((error) => {
      console.error(`Live contract check failed: ${error.message}`);
      process.exitCode = 1;
    });
  }
}

module.exports = { PROBES, validateContract, runChecks };
