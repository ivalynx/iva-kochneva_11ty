import assert from "node:assert/strict";
import test from "node:test";
import { typografHtml, typografText } from "./typograf.js";

const NBSP = "\u00A0";

test("RU: prepositions, postpositive particles, numbers, abbreviations, dashes", () => {
  assert.equal(
    typografText("Живу в Варне и работаю с людьми по всему миру — даже на краю света.", "ru"),
    `Живу в${NBSP}Варне и${NBSP}работаю с${NBSP}людьми по${NBSP}всему миру${NBSP}– даже на${NBSP}краю света.`
  );

  assert.equal(
    typografText("Хотелось бы знать, так ли это, да и в чем же дело?", "ru"),
    `Хотелось${NBSP}бы знать, так${NBSP}ли это, да${NBSP}и${NBSP}в${NBSP}чем${NBSP}же дело?`
  );

  assert.equal(
    typografText("С 2023 — 2026 гг. цена 10 € в г. Варна, № 5 и др.", "ru"),
    `С${NBSP}2023–2026${NBSP}гг. цена 10${NBSP}€ в${NBSP}г.${NBSP}Варна, №${NBSP}5 и${NBSP}др.`
  );
});

test("BG: prepositions, clitics, BAN/BERON spaced en-dash including year ranges", () => {
  assert.equal(
    typografText("Живея във Варна и работя с хора по целия свят — дори от 2019–2020 г. за 10 €.", "bg"),
    `Живея във${NBSP}Варна и${NBSP}работя с${NBSP}хора по${NBSP}целия свят${NBSP}– дори от${NBSP}2019${NBSP}– 2020${NBSP}г. за${NBSP}10${NBSP}€.`
  );

  assert.equal(
    typografText("Аз съм Ива. Помагам да се учиш и ѝ пиша, може ли така?", "bg"),
    `Аз${NBSP}съм Ива. Помагам да${NBSP}се${NBSP}учиш и${NBSP}ѝ${NBSP}пиша, може${NBSP}ли така?`
  );

  assert.equal(
    typografText("© 2023–2026 Ива Кочнева", "bg"),
    `© 2023${NBSP}– 2026 Ива Кочнева`
  );
});

test("EN: short words, AP-style spaced em-dash, unspaced numeric en-dash range", () => {
  assert.equal(
    typografText("I live in Varna—on the sea—from 2019—2020 for 10 €.", "en"),
    `I${NBSP}live in${NBSP}Varna${NBSP}— on${NBSP}the${NBSP}sea${NBSP}— from 2019–2020 for${NBSP}10${NBSP}€.`
  );
});

test("HTML: handles inline tag boundaries and preserves skipped tags & attributes", () => {
  const input = `<!doctype html>
<html lang="ru">
<head>
  <title>В мире — 2023 — 2026</title>
  <style>.a { content: "в а — б"; }</style>
</head>
<body>
  <p>Живу в <a href="https://example.com/a-b">Варне</a> — и <strong>работаю</strong>.</p>
  <pre><code>const x = "в доме — 2023 — 2026";</code></pre>
  <svg><title>Иконка в меню — 1</title></svg>
  <script>if (a < b && s !== "</svg>") { const msg = "в коде — нет"; }</script>
  <p>После скрипта в тексте всё работает.</p>
</body>
</html>`;

  const output = typografHtml(input);

  // Body text + inline tag boundaries processed
  assert.ok(output.includes(`<p>Живу в${NBSP}<a href="https://example.com/a-b">Варне</a>${NBSP}– и${NBSP}<strong>работаю</strong>.</p>`));
  assert.ok(output.includes(`<p>После скрипта в${NBSP}тексте всё работает.</p>`));

  // Skipped elements untouched
  assert.ok(output.includes(`<title>В мире — 2023 — 2026</title>`));
  assert.ok(output.includes(`.a { content: "в а — б"; }`));
  assert.ok(output.includes(`<code>const x = "в доме — 2023 — 2026";</code>`));
  assert.ok(output.includes(`<svg><title>Иконка в меню — 1</title></svg>`));
  assert.ok(output.includes(`if (a < b && s !== "</svg>") { const msg = "в коде — нет"; }`));

  // Idempotent on second run
  assert.equal(typografHtml(output), output);
});
