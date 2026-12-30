import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const SITE_FILES = [
  "index.html", "resume.html", "404.html", "sitemap.xml", "favicon.svg",
  "css", "fonts", "images", "js",
];

const SITE_URL = "https://durjanbabu55.github.io/portfolio/";

const problems = [];
const clean = (value) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const html = (value) =>
  clean(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rich = (value) => html(value).replace(/[\u0980-\u09FF]+(?:\s+[\u0980-\u09FF]+)*/g, '<span lang="bn">$&</span>');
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

const contact = load("contact") ?? {};
requireText(contact, ["email", "linkedin", "github", "photo", "photo_text"], "data/contact.json");
if (clean(contact.email) && !/^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/.test(clean(contact.email))) {
  problems.push('data/contact.json: "email" is not an email address');
}
for (const name of ["linkedin", "github"]) {
  if (clean(contact[name]) && !/^https:\/\/[^\s"<>]+$/.test(clean(contact[name]))) {
    problems.push(`data/contact.json: "${name}" must start with https://`);
  }
}

function pngSize(bytes) {
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function jpegSize(bytes) {
  let turned = false;
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const length = bytes.readUInt16BE(at + 2);
    if (marker === 0xe1 && bytes.toString("latin1", at + 4, at + 10) === "Exif\0\0") {
      try {
        turned = exifTurned(bytes.subarray(at + 10, at + 2 + length));
      } catch {}
    }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const height = bytes.readUInt16BE(at + 5);
      const width = bytes.readUInt16BE(at + 7);
      return turned ? { width: height, height: width } : { width, height };
    }
    at += 2 + length;
  }
  return null;
}

function exifTurned(tiff) {
  const little = tiff.toString("latin1", 0, 2) === "II";
  const short = (at) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const start = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  for (let entry = 0; entry < short(start); entry += 1) {
    const at = start + 2 + entry * 12;
    if (short(at) === 0x0112) return short(at + 8) >= 5;
  }
  return false;
}

function loadImage(value, place) {
  const path = clean(value).replace(/^\/+/, "");
  if (!path) return null;
  if (!/^images\/[A-Za-z0-9][A-Za-z0-9._\/-]*\.(jpe?g|png)$/i.test(path) || path.includes("..")) {
    problems.push(`${place}: use a JPG or PNG file from the images folder`);
    return null;
  }
  if (!existsSync(join(root, path))) {
    problems.push(`${place}: ${path} does not exist`);
    return null;
  }
  let size = null;
  try {
    const bytes = readFileSync(join(root, path));
    if (bytes.toString("latin1", 1, 4) === "PNG") size = pngSize(bytes);
    else if (bytes[0] === 0xff && bytes[1] === 0xd8) size = jpegSize(bytes);
  } catch {}
  if (!size) {
    problems.push(`${place}: ${path} is not a readable JPG or PNG file`);
    return null;
  }
  return { path, ...size };
}

const photo = loadImage(contact.photo, "data/contact.json, photo");
if (!existsSync(join(root, "images", "share-card.jpg"))) problems.push("images/share-card.jpg does not exist");

const projectPages = readdirSync(join(root, "data", "project-pages"))
  .filter((file) => file.endsWith(".json"))
  .map((file) => {
    const slug = file.slice(0, -5);
    const place = `data/project-pages/${file}`;
    const page = load("project-pages/" + slug) ?? {};
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) problems.push(`${place}: use only a-z, 0-9 and - in the file name`);
    requireText(page, ["title", "description", "lead"], place);
    if (!texts(page.how_it_is_built).length) problems.push(`${place}: "how_it_is_built" is empty`);
    return { ...page, slug, image: loadImage(page.screenshot, `${place}, screenshot`) };
  });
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
  if (page && !projectPages.some(({ slug }) => slug === page)) {
    problems.push(`data/main-projects.json: there is no project page "${page}"`);
  }
});

if (problems.length) {
  console.error("The site was not built:\n- " + problems.join("\n- "));
  process.exit(1);
}

function diagramRows(rows, indent) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => (Array.isArray(row?.boxes) ? row.boxes : []).filter((box) => clean(box?.name)))
    .filter((boxes) => boxes.length)
    .map((boxes) => {
      const list = boxes
        .map((box) => `<li><strong>${html(box.name)}</strong>${when(clean(box.note), `<span>${html(box.note)}</span>`)}</li>`)
        .join("");
      return `${indent}<li><ul>${list}</ul></li>\n`;
    })
    .join("");
}

function diagram(rows) {
  const items = diagramRows(rows, " ".repeat(16));
  if (!items) return "";
  return `            <div class="build">
              <h4>How it is built</h4>
              <ol>
${items}              </ol>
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

const icon = (shape) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
const icons = {
  email: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.500 6 8.500-6"/>'),
  linkedin: icon('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7.500 10.500v6M7.500 7.500v.01M11.500 16.500v-6M11.500 13c0-1.500 1-2.500 2.500-2.500s2.500 1 2.500 2.500v3.500"/>'),
  github: icon('<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14"/>'),
};
const email = html(contact.email);
const newTab = 'target="_blank" rel="noopener noreferrer"';
const newTabNote = '<span class="sr-only"> (opens in a new tab)</span>';
const shortUrl = (url) => html(clean(url).replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""));

const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Md. Durjan Babu",
  url: SITE_URL,
  image: SITE_URL + photo.path,
  jobTitle: "Software Developer",
  address: {
    "@type": "PostalAddress",
    addressLocality: clean(profile.location).split(",")[0],
    addressCountry: "BD",
  },
  alumniOf: {
    "@type": "CollegeOrUniversity",
    name: "Dhaka University of Engineering & Technology (DUET), Gazipur",
  },
  sameAs: [clean(contact.linkedin), clean(contact.github)],
};
const personJson = JSON.stringify(person, null, 2).replace(/</g, "\\u003c").replace(/^/gm, "  ");

const pages = {
  "index.html": {
    person: `  <script type="application/ld+json">\n${personJson}\n  </script>\n`,
    profiles: `            <li><a href="mailto:${email}">${icons.email}Email</a></li>
            <li><a href="${html(contact.linkedin)}" ${newTab}>${icons.linkedin}LinkedIn${newTabNote}</a></li>
            <li><a href="${html(contact.github)}" ${newTab}>${icons.github}GitHub${newTabNote}</a></li>
`,
    photo: `          <img src="${photo.path}" width="${photo.width}" height="${photo.height}" alt="${html(contact.photo_text)}">\n`,
    "contact-list": `            <li>${icons.email}<div><span class="muted">Email</span><a href="mailto:${email}">${email}</a></div><button class="copy-button" type="button" data-copy="${email}" aria-label="Copy email address">Copy</button><span class="sr-only copy-status" role="status"></span></li>
            <li>${icons.linkedin}<div><span class="muted">LinkedIn</span><a href="${html(contact.linkedin)}" ${newTab}>${shortUrl(contact.linkedin)}${newTabNote}</a></div></li>
            <li>${icons.github}<div><span class="muted">GitHub</span><a href="${html(contact.github)}" ${newTab}>${shortUrl(contact.github)}${newTabNote}</a></div></li>
`,
    form: `        <form class="contact-form" data-endpoint="" data-email="${email}" novalidate>\n`,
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
    contact: `        <li>${html(profile.location)}</li>
        <li><a href="mailto:${email}">${email}</a></li>
        <li><a href="${html(contact.linkedin)}">${shortUrl(contact.linkedin)}</a></li>
        <li><a href="${html(contact.github)}">${shortUrl(contact.github)}</a></li>
`,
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
  writeFileSync(join(root, file), text);
}

for (const [file, parts] of Object.entries(pages)) fill(file, parts);

const linkedPages = mainProjects.map((project) => clean(project.page)).filter(Boolean);
const orderedPages = [
  ...linkedPages.map((slug) => projectPages.find((page) => page.slug === slug)),
  ...projectPages.filter((page) => !linkedPages.includes(page.slug)),
];

function projectPage(page, index) {
  const project = mainProjects.find((item) => clean(item.page) === page.slug);
  const next = orderedPages[(index + 1) % orderedPages.length];
  const rows = diagramRows(project?.diagram, " ".repeat(12));
  const facts = (Array.isArray(page.facts) ? page.facts : []).filter((fact) => clean(fact?.label) && clean(fact?.text));
  const decisions = (Array.isArray(page.decisions) ? page.decisions : []).filter((item) => clean(item?.title) && clean(item?.text));
  const limits = texts(page.limits);
  const imageText = clean(page.screenshot_text) || `Screenshot of ${clean(page.title)}`;
  const values = {
    slug: page.slug,
    title: html(page.title),
    description: html(page.description),
    lead: rich(page.lead),
    facts: when(
      facts.length,
      `        <dl class="facts">
${facts.map((fact) => `          <div><dt>${html(fact.label)}</dt><dd>${rich(fact.text)}</dd></div>\n`).join("")}        </dl>
`
    ),
    screenshot: when(
      page.image,
      `        <img class="screenshot" src="../${page.image?.path}" width="${page.image?.width}" height="${page.image?.height}" alt="${html(imageText)}">\n`
    ),
    built: texts(page.how_it_is_built).map((text) => `          <p>${rich(text)}</p>\n`).join(""),
    diagram: when(rows, `        <div class="build">\n          <ol>\n${rows}          </ol>\n        </div>\n`),
    decisions: when(
      decisions.length,
      `    <section class="section">
      <div class="container split">
        <h2>Design decisions</h2>
        <div class="case-details">
${decisions
  .map((item) => `          <div>
            <h3>${rich(item.title)}</h3>
            <p>${rich(item.text)}</p>
          </div>
`)
  .join("")}        </div>
      </div>
    </section>

`
    ),
    limits: when(
      limits.length,
      `    <section class="section">
      <div class="container split">
        <h2>Current limits</h2>
        <ul class="case-limits">
${limits.map((text) => `          <li>${rich(text)}</li>\n`).join("")}        </ul>
      </div>
    </section>

`
    ),
    next: when(
      next !== page,
      `        <a class="button" href="${next.slug}.html">Next project: ${html(next.title)}</a>\n`
    ),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`templates/project.html: unknown value "${name}"`);
    return values[name];
  });
}

const template = readFileSync(join(root, "templates", "project.html"), "utf8").replace(/\r\n/g, "\n");
const projectFolder = join(root, "projects");
rmSync(projectFolder, { recursive: true, force: true });
mkdirSync(projectFolder);
orderedPages.forEach((page, index) => writeFileSync(join(projectFolder, page.slug + ".html"), projectPage(page, index)));

const addresses = ["", "resume.html", ...orderedPages.map((page) => `projects/${page.slug}.html`)];
writeFileSync(
  join(root, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((address) => `  <url><loc>${SITE_URL}${address}</loc></url>\n`).join("")}</urlset>
`
);

const output = join(root, "_site");
rmSync(output, { recursive: true, force: true });
mkdirSync(output);
for (const name of [...SITE_FILES, "projects"]) cpSync(join(root, name), join(output, name), { recursive: true });
console.log(`Built the home page, the résumé and ${orderedPages.length} project pages in _site.`);
