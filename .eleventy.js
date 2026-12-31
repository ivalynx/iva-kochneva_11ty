import { EleventyI18nPlugin } from "@11ty/eleventy";
import { eleventyImageTransformPlugin } from "@11ty/eleventy-img";
import eleventyNavigationPlugin from "@11ty/eleventy-navigation";
import fs from "node:fs";
import { typografHtml } from "./eleventy/typograf.js";

export default function(eleventyConfig) {
  eleventyConfig.addTransform("typograf", (content, outputPath) => {
    if (outputPath && outputPath.endsWith(".html")) {
      return typografHtml(content);
    }
    return content;
  });

  let mdParser;
  eleventyConfig.amendLibrary("md", (mdLib) => {
    mdParser = mdLib;
  });

  eleventyConfig.addFilter("markdown", (content) => {
    if (!content) return "";
    return mdParser ? mdParser.render(String(content)) : String(content);
  });

  eleventyConfig.addPlugin(EleventyI18nPlugin, {
    defaultLanguage: "bg", // Основной язык (в корне)
    errorMode: "allow-fallback",
  });
  
  eleventyConfig.addPlugin(eleventyImageTransformPlugin, {
    htmlOptions: {
    baseDir: "src" // корень для путей со слэшем — это папка src
    },
    extensions: "html",
    urlPath: "/img/", 
    outputDir: "./_site/img/",
    defaultAttributes: {
      loading: "lazy",
      decoding: "async",
    },
  });

  eleventyConfig.addPlugin(eleventyNavigationPlugin);

  eleventyConfig.setBrowserSyncConfig({
    callbacks: {
      ready: function(err, bs) {
        if (fs.existsSync('_site/404.html')) {
          const content_404 = fs.readFileSync('_site/404.html');
          bs.addMiddleware("*", (req, res) => {
            res.write(content_404);
            res.end();
          });
        }
      }
    }
  });

  eleventyConfig.addPassthroughCopy({ "src/assets/favicon": "/" });
  eleventyConfig.addPassthroughCopy("src/assets/img");
  eleventyConfig.ignores.add("src/assets/scss/");
  eleventyConfig.ignores.add("src/**/project.md");
  
  eleventyConfig.addFilter("is_string", function(obj) {
    return typeof obj === 'string';
  });

  eleventyConfig.addFilter("by_lang", function(collection, lang) {
    if (!Array.isArray(collection)) return [];
    return collection.filter((item) => item.data.lang === lang);
  });

  eleventyConfig.addFilter("sort_by_date_desc", function(collection, projectsMedia) {
    if (!Array.isArray(collection)) return [];
    const parseDate = (value) => {
      if (!value) return 0;
      if (value instanceof Date) return value.getTime();
      const m = String(value).trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
      if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    };
    const getDate = (item) => {
      const key = item.data.translationKey;
      return (projectsMedia && key && projectsMedia[key]?.date) || item.data.date;
    };
    return [...collection].sort((a, b) => parseDate(getDate(b)) - parseDate(getDate(a)));
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data"
    },
    templateFormats: ["md", "njk", "html"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk"
  };
};