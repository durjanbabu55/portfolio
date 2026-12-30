import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const SITE_FILES = [
  "index.html", "resume.html", "404.html", "sitemap.xml", "favicon.svg",
  "css", "fonts", "images", "js", "projects",
];

const problems = [];
const clean = (value) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const html = (value) =>
  clean(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const when = (condition, text) => (condition ? text : "");

function load(name) {
  try {
    return JSON.parse(readFileSync(join(root, "data", name + ".json"), "utf8"));
  } catch (error) {
    problems.push(`data/${name}.json: ${error.message}`);
    return null;
  }
}

function loadList(name, required) {
  const items = load(name);
  if (items === null) return [];
  if (!Array.isArray(items)) {
    problems.push(`data/${name}.json: expected a list`);
    return [];
  }
  items.forEach((item, index) => requireText(item, required, `data/${name}.json, item ${index + 1}`));
  return items;
}

function requireText(item, names, place) {
  for (const name of names) {
    if (!clean(item?.[name])) problems.push(`${place}: "${name}" is empty`);
  }
}

const texts = (list) => (Array.isArray(list) ? list.map(clean).filter(Boolean) : []);

const profile = load("profile") ?? {};
requireText(
  profile,
  ["headline", "location", "degree", "looking_for", "resume_summary", "activities"],
  "data/profile.json"
);
if (!texts(profile.about).length) problems.push('data/profile.json: "about" is empty');
const skills = loadList("skills", ["group"]);
skills.forEach((skill) => {
  if (!texts(skill?.items).length) problems.push(`data/skills.json: "${clean(skill?.group)}" has no skills`);
});
const experience = loadList("experience", ["title", "organisation"]);
const education = loadList("education", ["title", "organisation"]);
const mainProjects = loadList("main-projects", ["title", "summary", "tools", "resume_summary"]);
const moreProjects = loadList("more-projects", ["title", "summary"]);
mainProjects.forEach((project) => {
  const page = clean(project?.page);
  if (page && !(/^[a-z0-9-]+$/.test(page) && existsSync(join(root, "projects", page + ".html")))) {
    problems.push(`data/main-projects.json: projects/${page}.html does not exist`);
  }
});

if (problems.length) {
  console.error("The site was not built:\n- " + problems.join("\n- "));
  process.exit(1);
}

function diagram(rows) {
  const items = (Array.isArray(rows) ? rows : [])
    .map((row) => (Array.isArray(row?.boxes) ? row.boxes : []).filter((box) => clean(box?.name)))
    .filter((boxes) => boxes.length)
    .map((boxes) => {
      const list = boxes
        .map((box) => `<li><strong>${html(box.name)}</strong>${when(clean(box.note), `<span>${html(box.note)}</span>`)}</li>`)
        .join("");
      return `                <li><ul>${list}</ul></li>\n`;
    });
  if (!items.length) return "";
  return `            <div class="build">
              <h4>How it is built</h4>
              <ol>
${items.join("")}              </ol>
            </div>
`;
}

function mainProject(project) {
  const page = clean(project.page);
  const points = texts(project.points);
  const build = diagram(project.diagram);
  const linkText = clean(project.page_link_text) || `How ${clean(project.title)} works`;
  const list = `              <ul>
${points.map((point) => `                <li>${html(point)}</li>\n`).join("")}              </ul>
`;
  return `          <article class="project${when(!build, " no-diagram")}">
            <div class="project-main">
              <h3>${html(project.title)}${when(project.in_progress === true, ' <span class="state">In progress</span>')}</h3>
              <p>${html(project.summary)}</p>
${when(points.length, list)}${when(page || !build, `              <p class="tech">${html(project.tools)}</p>\n`)}${when(page, `              <a class="button case-link" href="projects/${page}.html">${html(linkText)}</a>\n`)}            </div>
${build}          </article>
`;
}

const moreProject = (project) => `          <li>
            <div class="more-name">
              <h4>${html(project.title)}</h4>
${when(clean(project.kind), `              <p class="muted">${html(project.kind)}</p>\n`)}            </div>
            <p>${html(project.summary)}</p>
${when(clean(project.tools), `            <p class="muted">${html(project.tools)}</p>\n`)}          </li>
`;

const entry = (item) => `              <li>
                <div>
                  <h4>${html(item.title)}</h4>
                  <p>${html(item.organisation)}</p>
${when(clean(item.description), `                  <p class="entry-note">${html(item.description)}</p>\n`)}                </div>
${when(clean(item.period), `                <p class="muted">${html(item.period)}</p>\n`)}              </li>
`;

const resumeEntry = (item) =>
  `          <li><div><h3>${html(item.title)}</h3><p>${html(item.organisation)}</p>${when(clean(item.description), `<p>${html(item.description)}</p>`)}</div>${when(clean(item.period), `<p class="muted">${html(item.period)}</p>`)}</li>\n`;

function resumeProject(project) {
  const page = clean(project.page);
  const title = html(project.title) + when(project.in_progress === true, " (in progress)");
  const heading = page ? `<a href="projects/${page}.html">${title}</a>` : title;
  return `          <li><h3>${heading}</h3><p>${html(project.resume_summary)}</p><p class="muted">${html(project.tools)}</p></li>\n`;
}

const skillRows = skills
  .map((skill) => `          <div><dt>${html(skill.group)}</dt><dd>${html(texts(skill.items).join(", "))}</dd></div>\n`)
  .join("");

const pages = {
  "index.html": {
    headline: `          <p class="lead">${html(profile.headline)}</p>\n`,
    facts: `          <div><dt>Location</dt><dd>${html(profile.location)}</dd></div>
          <div><dt>Degree</dt><dd>${html(profile.degree)}</dd></div>
          <div><dt>Looking for</dt><dd>${html(profile.looking_for)}</dd></div>
`,
    about: texts(profile.about)
      .map((text, index) => `          <p${when(index === 0, ' class="large"')}>${html(text)}</p>\n`)
      .join(""),
    "main-projects": mainProjects.map(mainProject).join(""),
    "more-projects": when(
      moreProjects.length,
      `        <h3 class="more-title">More projects</h3>
        <ul class="more">
${moreProjects.map(moreProject).join("")}        </ul>
`
    ),
    skills: skillRows,
    experience: experience.map(entry).join(""),
    education: education.map(entry).join(""),
  },
  "resume.html": {
    location: `        <li>${html(profile.location)}</li>\n`,
    summary: `        <p>${html(profile.resume_summary)}</p>\n`,
    skills: skillRows,
    "main-projects": mainProjects.map(resumeProject).join(""),
    experience: experience.map(resumeEntry).join(""),
    education: education.map(resumeEntry).join(""),
    activities: `        <p>${html(profile.activities)}</p>\n`,
  },
};

function fill(file, parts) {
  let text = readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
  for (const [name, content] of Object.entries(parts)) {
    const pattern = new RegExp(`(<!-- data:${name} -->\\n)[\\s\\S]*?([ \\t]*<!-- /data:${name} -->)`, "g");
    const count = (text.match(pattern) ?? []).length;
    if (count !== 1) throw new Error(`${file}: expected one "data:${name}" block, found ${count}`);
    text = text.replace(pattern, (_, start, end) => start + content + end);
  }
  if (file === "index.html") {
    const city = JSON.stringify(clean(profile.location).split(",")[0]).replace(/</g, "\\u003c");
    text = text.replace(/("addressLocality": )"[^"]*"/, (_, key) => key + city);
  }
  writeFileSync(join(root, file), text);
}

for (const [file, parts] of Object.entries(pages)) fill(file, parts);

const output = join(root, "_site");
rmSync(output, { recursive: true, force: true });
mkdirSync(output);
for (const name of SITE_FILES) cpSync(join(root, name), join(output, name), { recursive: true });
console.log("Built index.html and resume.html, and copied the site to _site.");
