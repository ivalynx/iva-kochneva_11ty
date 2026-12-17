import { EleventyI18nPlugin } from "@11ty/eleventy";
import { eleventyImageTransformPlugin } from "@11ty/eleventy-img";
import eleventyNavigationPlugin from "@11ty/eleventy-navigation";
import fs from "node:fs";

export default function(eleventyConfig) {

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
    return collection
      .filter((item) => item.data.lang === lang)
      .sort((a, b) => (a.data.order ?? 999) - (b.data.order ?? 999));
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