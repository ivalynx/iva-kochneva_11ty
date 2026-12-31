/**
 * Build-time HTML typographer for Eleventy (RU / BG / EN).
 *
 * Responsibilities:
 *  - Normalize dashes according to language rules:
 *      * ru: en-dash (–) with NBSP before it; unspaced en-dash for numeric ranges (2023–2026)
 *      * bg: en-dash (–) with NBSP before it, including numeric ranges (2023 – 2026, per BAN/BERON)
 *      * en: AP-style spaced em-dash (—) with NBSP before it; unspaced en-dash for numeric ranges (2023–2026)
 *  - Prevent hanging prepositions, conjunctions, particles, clitics, numbers+units, and initials
 *    using U+00A0 (non-breaking space), including across inline HTML tag boundaries (e.g. `в <a ...>`).
 *  - Never touch HTML attributes, comments, <head>, <script>, <style>, <code>, <pre>, <svg>, <textarea>, <noscript>.
 */

const NBSP = "\u00A0";

const SKIP_TAGS = new Set([
  "head",
  "script",
  "style",
  "code",
  "pre",
  "kbd",
  "samp",
  "svg",
  "textarea",
  "noscript",
]);

const INLINE_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "bdi",
  "bdo",
  "cite",
  "data",
  "del",
  "dfn",
  "em",
  "i",
  "ins",
  "mark",
  "q",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "var",
]);

const LEADING_WORDS = {
  ru: [
    // 1-letter
    "а", "в", "и", "к", "о", "с", "у", "я",
    // 2-letter prepositions, conjunctions, particles
    "во", "да", "до", "за", "из", "ко", "на", "не", "ни", "но", "об", "от", "по", "со", "то", "ну", "уж",
    // 3-letter common prepositions & conjunctions
    "без", "вне", "вот", "где", "для", "ещё", "еще", "изо", "или", "как", "кто", "над", "обо", "ото", "под", "при", "про", "тем", "уже", "чем", "что",
  ],
  bg: [
    // 1-letter
    "а", "в", "е", "и", "о", "с", "у", "я", "ѝ",
    // 2-letter prepositions, conjunctions, proclitics & short verbs
    "аз", "въ", "да", "до", "за", "из", "на", "не", "ни", "но", "от", "по", "са", "се", "си", "че", "ще",
    // 3+ short prepositions & conjunctions
    "ако", "без", "във", "зад", "или", "към", "над", "под", "при", "със", "като", "пред", "през", "чрез",
  ],
  en: [
    // 1-2 letter articles, prepositions, conjunctions, pronouns
    "a", "I", "an", "as", "at", "be", "by", "do", "go", "he", "if", "in", "is", "it", "me", "my", "no", "of", "on", "or", "so", "to", "up", "us", "we",
    // Common short 3-letter function words
    "and", "are", "but", "for", "nor", "the", "via", "per",
  ],
};

const POST_PARTICLES = {
  ru: ["бы", "же", "ли", "б", "ж", "ль"],
  bg: ["ли"],
  en: [],
};

const UNITS = {
  ru: "€|\\$|%|₽|лв\\.?|г\\.?|гг\\.?|в\\.?|вв\\.?|см|мм|м|км|кг|ч|мин|сек|шт\\.?|р\\.?|руб\\.?|тыс\\.?|млн\\.?|млрд\\.?",
  bg: "€|\\$|%|лв\\.?|г\\.?|гг\\.?|в\\.?|вв\\.?|см|мм|м|км|кг|ч\\.?|мин\\.?|сек\\.?|бр\\.?|хил\\.?|млн\\.?",
  en: "€|\\$|%|cm|mm|m|km|kg|h|hr|hrs|min|px|rem|em",
};

const LEFT_BOUNDARY = "(^|[\\s\\u00A0(\\[«„“\"'])";
const RIGHT_PUNCT_OR_SPACE = "(?=$|[\\s\\u00A0.,!?;:)\\]}»”“\"'])";

function buildLeadingRegex(words) {
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  // Match horizontal spaces (not newlines, which may separate indentation)
  return new RegExp(`${LEFT_BOUNDARY}(${escaped.join("|")})[ \\t]+(?=[^\\s\\u00A0])`, "giu");
}

function buildTrailingBoundaryRegex(words) {
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`${LEFT_BOUNDARY}(${escaped.join("|")})[ \\t]+$`, "iu");
}

function buildPostParticleRegex(particles) {
  if (!particles.length) return null;
  const escaped = particles.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?<=[\\p{L}\\p{N}])[ \\t]+(${escaped.join("|")})${RIGHT_PUNCT_OR_SPACE}`, "giu");
}

const COMPILED = {};
for (const lang of ["ru", "bg", "en"]) {
  COMPILED[lang] = {
    leading: buildLeadingRegex(LEADING_WORDS[lang]),
    trailing: buildTrailingBoundaryRegex(LEADING_WORDS[lang]),
    post: buildPostParticleRegex(POST_PARTICLES[lang]),
    units: new RegExp(`(\\d)[ \\t]+(${UNITS[lang]})${RIGHT_PUNCT_OR_SPACE}`, "giu"),
  };
}

/**
 * Normalize dashes in a plain text segment according to language conventions.
 */
function normalizeDashes(text, lang, prevIsInlineClose = false) {
  let out = text;

  if (lang === "bg") {
    // Numeric/year ranges: BG (BAN 2012 / BERON) uses spaced en-dash with NBSP before it.
    out = out.replace(/(\d)[ \t\u00A0]*[—–][ \t\u00A0]*(\d)/g, `$1${NBSP}– $2`);
    // Unspaced em-dash between words -> spaced en-dash
    out = out.replace(/([\p{L}\p{N})»”"'])—([\p{L}\p{N}(«„“"'])/gu, `$1${NBSP}– $2`);
    // Any spaced em-dash or en-dash -> NBSP + en-dash + regular space
    out = out.replace(/([^\s\u00A0])[ \t\u00A0]+[—–][ \t]+/g, `$1${NBSP}– `);
    if (prevIsInlineClose) {
      out = out.replace(/^[ \t\u00A0]+[—–][ \t]+/, `${NBSP}– `);
    }
    return out;
  }

  if (lang === "ru") {
    // Numeric/year ranges: unspaced en-dash (2023–2026)
    out = out.replace(/(\d)[ \t\u00A0]*[—–][ \t\u00A0]*(\d)/g, "$1–$2");
    // Unspaced em-dash between letters -> spaced en-dash
    out = out.replace(/([\p{L}\p{N})»”"'])—([\p{L}\p{N}(«„“"'])/gu, `$1${NBSP}– $2`);
    // Spaced em-dash or en-dash -> NBSP + en-dash + regular space
    out = out.replace(/([^\s\u00A0])[ \t\u00A0]+[—–][ \t]+/g, `$1${NBSP}– `);
    if (prevIsInlineClose) {
      out = out.replace(/^[ \t\u00A0]+[—–][ \t]+/, `${NBSP}– `);
    }
    return out;
  }

  if (lang === "en") {
    // Numeric/year ranges: unspaced en-dash (2023–2026)
    out = out.replace(/(\d)[ \t\u00A0]*[—–][ \t\u00A0]*(\d)/g, "$1–$2");
    // Unspaced em-dash between words/punctuation -> AP-style spaced em-dash with NBSP before it
    out = out.replace(/([\p{L}\p{N})»”"'])—([\p{L}\p{N}(«„“"'])/gu, `$1${NBSP}— $2`);
    // Spaced em-dash or en-dash between words -> NBSP + em-dash + regular space
    out = out.replace(/([^\s\u00A0])[ \t\u00A0]+[—–][ \t]+/g, `$1${NBSP}— `);
    if (prevIsInlineClose) {
      out = out.replace(/^[ \t\u00A0]+[—–][ \t]+/, `${NBSP}— `);
    }
    return out;
  }

  return out;
}

/**
 * Apply language-specific typography rules to a plain text node.
 */
export function typografText(text, lang, options = {}) {
  const { prevIsInlineClose = false, nextIsInlineOpen = false } = options;
  const rules = COMPILED[lang];
  if (!rules || !text) return text;

  // Normalize HTML &nbsp; entity to actual U+00A0 inside text nodes so rules work uniformly
  let out = text.replace(/&nbsp;/g, NBSP);

  // 1. Normalize dashes and bind NBSP before them
  out = normalizeDashes(out, lang, prevIsInlineClose);

  // 2. Bind numbers with units, symbols, and common abbreviations
  out = out.replace(rules.units, `$1${NBSP}$2`);
  out = out.replace(/(№|§|No\.)[ \t]+(\d)/g, `$1${NBSP}$2`);

  if (lang === "ru") {
    out = out.replace(/(^|[\s\u00A0(])(и)[ \t]+(др\.|т\.[ \t]*д\.|т\.[ \t]*п\.)/giu, (m, pre, w1, w2) => {
      return `${pre}${w1}${NBSP}${w2.replace(/[ \t]+/g, NBSP)}`;
    });
    out = out.replace(/(^|[\s\u00A0(])(т\.)[ \t]+(е\.|к\.|д\.|п\.)/giu, `$1$2${NBSP}$3`);
    out = out.replace(/(^|[\s\u00A0(])(г\.)[ \t]+(?=\p{Lu})/gu, `$1$2${NBSP}`);
  } else if (lang === "bg") {
    out = out.replace(/(^|[\s\u00A0(])(и)[ \t]+(др\.)/giu, `$1$2${NBSP}$3`);
    out = out.replace(/(^|[\s\u00A0(])(т\.)[ \t]+(е\.|нар\.|н\.)/giu, `$1$2${NBSP}$3`);
    out = out.replace(/(^|[\s\u00A0(])(гр\.|св\.|ул\.)[ \t]+(?=[\p{Lu}„"«])/gu, `$1$2${NBSP}`);
  }

  // 3. Initials (e.g. "И. Кочнева" -> "И.\u00A0Кочнева")
  out = out.replace(/(^|[\s\u00A0(])(\p{Lu}\.)[ \t]+(\p{Lu})/gu, `$1$2${NBSP}$3`);

  // 4. Postpositive particles (RU: бы/же/ли/б/ж/ль; BG: ли)
  if (rules.post) {
    out = out.replace(rules.post, `${NBSP}$1`);
  }

  // 5. Short leading prepositions, conjunctions, particles & clitics.
  // Run two passes to handle chained short words (e.g. "и в на деле" -> "и\u00A0в\u00A0на\u00A0деле").
  out = out.replace(rules.leading, `$1$2${NBSP}`);
  out = out.replace(rules.leading, `$1$2${NBSP}`);

  // 6. Bind trailing preposition/conjunction right before an opening inline tag (e.g. `в <a ...>`)
  if (nextIsInlineOpen) {
    out = out.replace(rules.trailing, `$1$2${NBSP}`);
  }

  return out;
}

/**
 * Detect page language from <html lang="..."> attribute.
 */
export function detectHtmlLang(html) {
  const match = html.match(/<html\b[^>]*\blang=["']([a-zA-Z]{2})(?:-[a-zA-Z0-9]+)?["']/i);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Tokenize HTML into tags, comments/doctypes, and text segments without external dependencies.
 */
function tokenizeHtml(html) {
  const tokens = [];
  const len = html.length;
  let i = 0;

  while (i < len) {
    if (html[i] === "<") {
      // HTML comment
      if (html.startsWith("<!--", i)) {
        const end = html.indexOf("-->", i + 4);
        const close = end === -1 ? len : end + 3;
        tokens.push({ type: "comment", raw: html.slice(i, close) });
        i = close;
        continue;
      }

      // DOCTYPE or processing instruction
      if (html.startsWith("<!", i) || html.startsWith("<?", i)) {
        const end = html.indexOf(">", i + 2);
        const close = end === -1 ? len : end + 1;
        tokens.push({ type: "meta", raw: html.slice(i, close) });
        i = close;
        continue;
      }

      // Regular HTML tag (respect quoted attribute values containing '>')
      let j = i + 1;
      let quote = null;
      while (j < len) {
        const ch = html[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          j += 1;
          break;
        }
        j += 1;
      }
      const raw = html.slice(i, j);
      const tagMatch = raw.match(/^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)/);
      if (tagMatch) {
        const isClosing = tagMatch[1] === "/";
        const name = tagMatch[2].toLowerCase();
        const isSelfClosing = !isClosing && /\/\s*>$/.test(raw);
        tokens.push({ type: "tag", raw, name, isClosing, isSelfClosing });

        // HTML5 raw-text elements: scan straight to matching closing tag
        if (!isClosing && !isSelfClosing && (name === "script" || name === "style" || name === "textarea")) {
          const closeRe = new RegExp(`<\\/\\s*${name}\\s*>`, "i");
          const rest = html.slice(j);
          const closeMatch = closeRe.exec(rest);
          if (closeMatch) {
            const contentEnd = j + closeMatch.index;
            if (contentEnd > j) {
              tokens.push({ type: "raw", raw: html.slice(j, contentEnd) });
            }
            const closeEnd = contentEnd + closeMatch[0].length;
            tokens.push({
              type: "tag",
              raw: html.slice(contentEnd, closeEnd),
              name,
              isClosing: true,
              isSelfClosing: false,
            });
            i = closeEnd;
            continue;
          }
        }
      } else {
        // Lone '<' inside text
        tokens.push({ type: "text", raw });
      }
      i = j;
      continue;
    }

    const nextLt = html.indexOf("<", i);
    const end = nextLt === -1 ? len : nextLt;
    tokens.push({ type: "text", raw: html.slice(i, end) });
    i = end;
  }

  return tokens;
}

/**
 * Transform rendered HTML with language-aware typography rules.
 */
export function typografHtml(html, explicitLang) {
  if (typeof html !== "string" || !html) return html;
  const lang = (explicitLang || detectHtmlLang(html) || "").toLowerCase();
  if (!COMPILED[lang]) return html;

  const tokens = tokenizeHtml(html);
  const skipStack = [];
  const out = new Array(tokens.length);

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];

    if (token.type === "tag") {
      if (SKIP_TAGS.has(token.name)) {
        if (token.isClosing) {
          // Pop matching skip tag (tolerant of nesting)
          const idx = skipStack.lastIndexOf(token.name);
          if (idx !== -1) skipStack.splice(idx, 1);
        } else if (!token.isSelfClosing) {
          skipStack.push(token.name);
        }
      }
      out[i] = token.raw;
      continue;
    }

    if (token.type !== "text" || skipStack.length > 0) {
      out[i] = token.raw;
      continue;
    }

    // Check immediate neighbors for inline tag boundaries
    const prev = i > 0 ? tokens[i - 1] : null;
    const next = i + 1 < tokens.length ? tokens[i + 1] : null;
    const prevIsInlineClose = Boolean(prev && prev.type === "tag" && prev.isClosing && INLINE_TAGS.has(prev.name));
    const nextIsInlineOpen = Boolean(next && next.type === "tag" && !next.isClosing && !next.isSelfClosing && INLINE_TAGS.has(next.name));

    out[i] = typografText(token.raw, lang, { prevIsInlineClose, nextIsInlineOpen });
  }

  return out.join("");
}
