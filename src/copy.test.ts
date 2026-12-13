import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");

function htmlFiles(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...htmlFiles(path));
    else if (name.endsWith(".html")) found.push(path);
  }
  return found;
}

const pages = htmlFiles(root);
const publicCopy = pages
  .map((path) => readFileSync(path, "utf8").replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ""))
  .join("\n");

describe("public pages", () => {
  it("include the tally pages, privacy and contact", () => {
    const names = pages.map((path) => path.slice(root.length));
    expect(names).toContain("/index.html");
    expect(names).toContain("/posts/index.html");
    expect(names).toContain("/postcrete/index.html");
    expect(names).toContain("/gravel-boards/index.html");
    expect(names).toContain("/height/index.html");
    expect(names).toContain("/privacy/index.html");
    expect(names).toContain("/contact/index.html");
    expect(names).toContain("/about/index.html");
    expect(names).toContain("/closeboard/index.html");
    expect(names).toContain("/fence-cost/index.html");
  });

  it("stay in this brand's voice", () => {
    // Aivora and affiliate names are allowed on the About page only.
    const banned = [
      /TODO/,
      /FIXME/,
      /TBD/,
      /lorem ipsum/i,
      /Wickes/i,
      /B&Q/i,
      /coming soon/i,
      /permitted development/i,
      /one metre/i,
      /two metres/i,
      /1 metre/i,
      /2 metres/i,
      /you can put up/i,
      /you will not need/i,
    ];
    for (const pattern of banned) {
      expect(publicCopy, pattern.source).not.toMatch(pattern);
    }
    const copyWithoutAbout = pages
      .filter((path) => !path.endsWith("/about/index.html"))
      .map((path) => readFileSync(path, "utf8").replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ""))
      .join("\n");
    expect(copyWithoutAbout).not.toMatch(/Aivora/i);
    expect(copyWithoutAbout).not.toMatch(/amazon/i);
  });

  it("point the height note at the council and the Planning Portal", () => {
    const height = readFileSync(join(root, "height/index.html"), "utf8");
    expect(height).toContain("https://www.planningportal.co.uk/permission/common-projects/fences-gates-and-garden-walls");
    expect(height).toContain("https://www.planningportal.co.uk/find-your-local-planning-authority");
    expect(height).toContain("not planning advice");
    expect(height).not.toContain("<!--form-->");
    expect(height).not.toContain('name="robots"');
  });

  it("keeps the preview host noindex off the pages, and indexes every live page", () => {
    const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")) as {
      headers: { source: string; has: { type: string; value: string }[]; headers: { key: string; value: string }[] }[];
    };
    const hosts = vercel.headers.flatMap((rule) => rule.has.map((item) => item.value));
    expect(hosts).toContain("panelbay.vercel.app");
    expect(hosts.every((host) => host === "panelbay.vercel.app")).toBe(true);
    for (const rule of vercel.headers) {
      expect(rule.headers).toContainEqual({ key: "X-Robots-Tag", value: "noindex, follow" });
    }
    expect(publicCopy).not.toMatch(/panelbay\.vercel\.app/);
    expect(publicCopy).not.toMatch(/https:\/\/panelbay\.co\.uk/);
    expect(publicCopy.split("vora+panelbay@mail.grokbot.com").join("")).not.toMatch(/@/);
    expect(readFileSync(join(root, "index.html"), "utf8")).toContain(
      '<link rel="canonical" href="https://www.panelbay.co.uk/">',
    );
    expect(readFileSync(join(root, "height/index.html"), "utf8")).toContain(
      '<link rel="canonical" href="https://www.panelbay.co.uk/height/">',
    );
    expect(readFileSync(join(root, "privacy/index.html"), "utf8")).toContain(
      '<link rel="canonical" href="https://www.panelbay.co.uk/privacy/">',
    );
    expect(readFileSync(join(root, "contact/index.html"), "utf8")).toContain(
      '<link rel="canonical" href="https://www.panelbay.co.uk/contact/">',
    );
    for (const [path, url] of [["posts/index.html", "/posts/"], ["postcrete/index.html", "/postcrete/"], ["gravel-boards/index.html", "/gravel-boards/"]]) {
      expect(readFileSync(join(root, path), "utf8")).toContain(`<link rel="canonical" href="https://www.panelbay.co.uk${url}">`);
    }
    const sitemap = readFileSync(join(root, "public/sitemap.xml"), "utf8");
    expect(sitemap).toContain("https://www.panelbay.co.uk/");
    expect(sitemap).toContain("https://www.panelbay.co.uk/height/");
    expect(sitemap).toContain("https://www.panelbay.co.uk/privacy/");
    expect(sitemap).toContain("https://www.panelbay.co.uk/contact/");
    for (const url of ["/posts/", "/postcrete/", "/gravel-boards/"]) expect(sitemap).toContain(`https://www.panelbay.co.uk${url}`);
    expect(sitemap).not.toMatch(/vercel\.app/);
    const robots = readFileSync(join(root, "public/robots.txt"), "utf8");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("Sitemap: https://www.panelbay.co.uk/sitemap.xml");
    expect(robots).not.toMatch(/Disallow:/);

    for (const path of ["posts/index.html", "postcrete/index.html", "gravel-boards/index.html", "index.html", "height/index.html", "privacy/index.html", "contact/index.html"]) {
      expect(readFileSync(join(root, path), "utf8")).not.toContain('name="robots"');
    }
  });

  it("names the publisher and keeps privacy and contact short", () => {
    for (const path of pages.filter((file) => !file.includes("/partials/"))) {
      const html = readFileSync(path, "utf8");
      expect(html).toContain("Published by Panel Bay.");
      expect(html).toContain('href="/contact/"');
    }
    const privacy = readFileSync(join(root, "privacy/index.html"), "utf8");
    expect(privacy).toContain("The tally runs in the browser.");
    expect(privacy).toContain("There are no accounts");
    expect(privacy).toContain("Vercel Web Analytics and Speed Insights");
    expect(privacy).toContain("Google Analytics only loads if you click Accept");
    const contact = readFileSync(join(root, "contact/index.html"), "utf8");
    expect(contact).toContain("mailto:vora+panelbay@mail.grokbot.com");
    expect(contact).not.toContain("no inbox on this preview");
    expect(contact).toContain("does not take accounts");
    const about = readFileSync(join(root, "about/index.html"), "utf8");
    expect(about).toContain("run by Aivora Digital");
    expect(about).toContain("affiliate link");
    const posts = readFileSync(join(root, "posts/index.html"), "utf8");
    expect(posts).toContain("1.8 m high");
    expect(posts).not.toContain("1.8 m panel");
    const postcrete = readFileSync(join(root, "postcrete/index.html"), "utf8");
    expect(postcrete).toContain("Heidelberg PostFix");
    expect(postcrete).toContain("June 2025");
    expect(postcrete).toContain("Blue Circle");
    expect(postcrete).toContain("December 2023");
    const home = readFileSync(join(root, "index.html"), "utf8");
    expect(home).toContain("taken up in the joints");
    expect(home).toContain("short of another full panel");
  });
});
