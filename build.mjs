import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const SITE_FOLDERS = ["css", "fonts", "images", "js"];
const SECTIONS = ["about", "projects", "skills", "experience", "contact"];
const RESUME_SECTIONS = ["summary", "experience", "projects", "skills", "education", "activities"];
const MESSAGES = ["name", "email", "subject", "message", "sending", "sent", "failed", "email_app", "long", "long_copied", "copied", "copied_spoken", "not_copied", "not_copied_spoken"];
const CORNERS = { square: [0, 0, 0], "slightly rounded": [8, 6, 7], round: [16, 12, 15] };
const SITE_URL = "https://durjanbabu55.github.io/portfolio/";
const BASE = new URL(SITE_URL).pathname;

const problems = [];
const clean = (value) =>
  typeof value === "string" || typeof value === "number" ? String(value).trim().replace(/\s+/g, " ") : "";
const html = (value) =>
  clean(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rich = (value) => html(value).replace(/[\u0980-\u09FF]+(?:\s+[\u0980-\u09FF]+)*/g, '<span lang="bn">$&</span>');
const when = (condition, text) => (condition ? text : "");

function load(name) {
  try {
    const content = JSON.parse(readFileSync(join(root, "data", name + ".json"), "utf8"));
    if (content === null) throw new Error("the file has no content");
    return content;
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

function stopOnProblems() {
  if (!problems.length) return;
  console.error("The site was not built:\n- " + [...new Set(problems)].join("\n- "));
  process.exit(1);
}

const siteTexts = load("texts") ?? {};
function siteText(path) {
  const value = path.split(".").reduce((item, key) => item?.[key], siteTexts);
  if (!clean(value)) problems.push(`data/texts.json: "${path}" is empty`);
  return html(value);
}

const profile = load("profile") ?? {};
requireText(
  profile,
  ["name", "headline", "location", "degree", "looking_for", "resume_summary", "activities"],
  "data/profile.json"
);
if (!texts(profile.roles).length) problems.push('data/profile.json: "roles" is empty');
if (!texts(profile.about).length) problems.push('data/profile.json: "about" is empty');

const contact = load("contact") ?? {};
requireText(contact, ["email", "linkedin", "github", "photo", "photo_text"], "data/contact.json");
if (clean(contact.email) && !/^[^\s@"<>:]+@[^\s@"<>]+\.[^\s@"<>]+$/.test(clean(contact.email))) {
  problems.push('data/contact.json: "email" is not an email address');
}
const webAddress = /^https:\/\/[^\s"<>]+$/;
for (const name of ["linkedin", "github"]) {
  if (clean(contact[name]) && !webAddress.test(clean(contact[name]))) {
    problems.push(`data/contact.json: "${name}" must start with https://`);
  }
}
const moreLinks = Array.isArray(contact.links) ? contact.links : [];
moreLinks.forEach((link, index) => {
  const place = `data/contact.json, link ${index + 1}`;
  requireText(link, ["label", "address"], place);
  if (clean(link?.address) && !webAddress.test(clean(link.address))) problems.push(`${place}: "address" must start with https://`);
});

requireText(siteTexts.messages, MESSAGES, "data/texts.json, messages");
const messages = Object.fromEntries(
  MESSAGES.map((key) => [key, clean(siteTexts.messages?.[key]).replaceAll("{email}", clean(contact.email))])
);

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

const formAddress = clean(contact.form_address);
if (formAddress && !/^https:\/\/formspree\.io\/f\/[A-Za-z0-9]+$/.test(formAddress)) {
  problems.push('data/contact.json: "form_address" must look like https://formspree.io/f/abcdwxyz');
}

const photo = loadImage(contact.photo, "data/contact.json, photo");

const design = load("design") ?? {};
requireText(design, ["colour", "colour_dark", "corners", "share_image", "share_text"], "data/design.json");
const shareImage = loadImage(design.share_image, "data/design.json, share_image");
function readSections(name, allowed) {
  const listed = texts(design[name]);
  if (!listed.length) problems.push(`data/design.json: "${name}" is empty`);
  if (new Set(listed).size !== listed.length) problems.push(`data/design.json: "${name}" lists a section twice`);
  listed.forEach((section) => {
    if (!allowed.includes(section)) problems.push(`data/design.json, ${name}: there is no section "${section}"`);
  });
  return listed;
}
const listedSections = readSections("sections", SECTIONS);
const resumeSections = readSections("resume_sections", RESUME_SECTIONS);
if (clean(design.corners) && !Object.hasOwn(CORNERS, clean(design.corners))) {
  problems.push(`data/design.json: "corners" must be one of: ${Object.keys(CORNERS).join(", ")}`);
}

const channels = (colour) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
const mix = (colour, other, share) =>
  "#" + channels(colour).map((value, index) => Math.round(value * (1 - share) + channels(other)[index] * share).toString(16).padStart(2, "0")).join("");
function brightness(colour) {
  const [r, g, b] = channels(colour).map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(first, second) {
  const [light, dark] = [brightness(first), brightness(second)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
function readColour(name, background, advice) {
  const colour = clean(design[name]).toLowerCase();
  if (!colour) return "#000000";
  if (!/^#[0-9a-f]{6}$/.test(colour)) {
    problems.push(`data/design.json: "${name}" must look like #1c3d6e`);
    return "#000000";
  }
  if (contrast(colour, background) < 4.5) problems.push(`data/design.json: "${name}" is hard to read, choose a ${advice} colour`);
  return colour;
}
const colour = readColour("colour", "#f3f5f8", "darker");
const colourDark = readColour("colour_dark", "#1c2634", "lighter");

const pagesFolder = join(root, "data", "project-pages");
const projectPages = (existsSync(pagesFolder) ? readdirSync(pagesFolder) : [])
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

stopOnProblems();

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
              <h4>${siteText("home.how_it_is_built")}</h4>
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
              <h3>${html(project.title)}${when(project.in_progress === true, ` <span class="state">${siteText("home.in_progress")}</span>`)}</h3>
              <p>${html(project.summary)}</p>
${when(points.length, list)}              <p class="tech">${html(project.tools)}</p>
${when(page, `              <a class="button case-link" href="projects/${page}.html">${html(linkText)}</a>\n`)}            </div>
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
                </div>
${when(clean(item.period), `                <p class="muted">${html(item.period)}</p>\n`)}${when(clean(item.description), `                <p class="entry-note">${html(item.description)}</p>\n`)}              </li>
`;

const resumeEntry = (item) => `            <li class="resume-entry">
              <h3>${html(item.title)}</h3>
              <p>${html(item.organisation)}</p>
${when(clean(item.period), `              <p class="entry-date">${html(item.period)}</p>\n`)}${when(clean(item.description), `              <p class="entry-detail">${html(item.description)}</p>\n`)}            </li>
`;

function resumeProject(project) {
  const page = clean(project.page);
  const title = page ? `<a href="${SITE_URL}projects/${page}.html">${html(project.title)}</a>` : html(project.title);
  const state = when(project.in_progress === true, ` <span class="state">(${siteText("home.in_progress").toLowerCase()})</span>`);
  return `            <li class="resume-project">
              <h3>${title}${state}</h3>
              <p>${html(project.resume_summary)}</p>
              <p class="project-tools">${html(project.tools)}</p>
            </li>
`;
}

const skillRows = skills
  .map((skill) => `          <div><dt>${html(skill.group)}</dt><dd>${html(texts(skill.items).join(", "))}</dd></div>\n`)
  .join("");

const icon = (shape) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
const icons = {
  email: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.500 6 8.500-6"/>'),
  linkedin: icon('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7.500 10.500v6M7.500 7.500v.01M11.500 16.500v-6M11.500 13c0-1.500 1-2.500 2.500-2.500s2.500 1 2.500 2.500v3.500"/>'),
  github: icon('<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14"/>'),
  link: icon('<path d="M10 14a4.500 4.500 0 0 0 6.400 0l3-3a4.500 4.500 0 0 0-6.400-6.400l-1 1M14 10a4.500 4.500 0 0 0-6.400 0l-3 3a4.500 4.500 0 0 0 6.400 6.400l1-1"/>'),
};
const email = html(contact.email);
const newTab = 'target="_blank" rel="noopener noreferrer"';
const newTabNote = '<span class="sr-only"> (opens in a new tab)</span>';
const shortUrl = (url) => html(clean(url).replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""));

const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: clean(profile.name),
  url: SITE_URL,
  image: SITE_URL + photo.path,
  jobTitle: texts(profile.roles)[0],
  address: clean(profile.location),
  sameAs: [clean(contact.linkedin), clean(contact.github), ...moreLinks.map((link) => clean(link.address))],
};
const personJson = JSON.stringify(person, null, 2).replace(/</g, "\\u003c").replace(/^/gm, "  ");

const emptySections = {
  projects: !mainProjects.length && !moreProjects.length,
  skills: !skills.length,
  experience: !experience.length && !education.length,
};
const sections = listedSections.filter((section) => !emptySections[section]);

const name = html(profile.name);
const roles = texts(profile.roles).map(html);
const shared = {
  name,
  role_line: roles.join(", "),
  site_url: SITE_URL,
  site_text: shortUrl(SITE_URL),
  share_url: SITE_URL + shareImage.path,
  share_width: shareImage.width,
  share_height: shareImage.height,
  share_text: html(design.share_text),
  colour,
  colour_dark: colourDark,
};

function navigation(home, resume, current) {
  const links = sections.map((section) => ({ id: section, href: `${home}#${section}` }));
  const contactAt = links.findIndex((link) => link.id === "contact");
  links.splice(contactAt < 0 ? links.length : contactAt, 0, { id: "resume", href: resume });
  const mark = { resume: ' aria-current="page"', projects: ' aria-current="true"' };
  return links
    .map(({ id, href }) => `          <li><a href="${href}"${when(id === current, mark[id])}>${siteText("menu." + id)}</a></li>\n`)
    .join("");
}

const footerLinks = (resume) => `        <li><a href="mailto:${email}">${siteText("buttons.email")}</a></li>
        <li><a href="${html(contact.linkedin)}" ${newTab}>${siteText("buttons.linkedin")}${newTabNote}</a></li>
        <li><a href="${html(contact.github)}" ${newTab}>${siteText("buttons.github")}${newTabNote}</a></li>
        <li><a href="${resume}">${siteText("buttons.resume")}</a></li>
`;

const button = (href, text, first) => `            <a class="button${when(first, " primary")}" href="${href}">${text}</a>\n`;
const heroButtons = [
  sections.includes("projects") && ["#projects", siteText("buttons.projects")],
  ["resume.html", siteText("buttons.resume")],
  sections.includes("contact") && ["#contact", siteText("buttons.contact")],
].filter(Boolean);

const portrait = `          <img src="${photo.path}" width="${photo.width}" height="${photo.height}" alt="${html(contact.photo_text)}">\n`;

const pages = {
  "index.html": {
    nav: navigation("", "resume.html"),
    footer_links: footerLinks("resume.html"),
    roles: roles.map((role) => `<span>${role}</span>`).join(' <span aria-hidden="true">|</span> '),
    hero_buttons: heroButtons.map(([href, text], index) => button(href, text, index === 0)).join(""),
    person: `  <script type="application/ld+json">\n${personJson}\n  </script>\n`,
    profiles: `            <li><a href="mailto:${email}">${icons.email}${siteText("buttons.email")}</a></li>
            <li><a href="${html(contact.linkedin)}" ${newTab}>${icons.linkedin}${siteText("buttons.linkedin")}${newTabNote}</a></li>
            <li><a href="${html(contact.github)}" ${newTab}>${icons.github}${siteText("buttons.github")}${newTabNote}</a></li>
${moreLinks.map((link) => `            <li><a href="${html(link.address)}" ${newTab}>${icons.link}${html(link.label)}${newTabNote}</a></li>\n`).join("")}`,
    photo: portrait,
    contact_list: `            <li>${icons.email}<div><span class="muted">${siteText("buttons.email")}</span><a href="mailto:${email}">${email}</a></div><button class="copy-button" type="button" data-copy="${email}" aria-label="Copy email address">${siteText("buttons.copy")}</button><span class="sr-only copy-status" role="status"></span></li>
            <li>${icons.linkedin}<div><span class="muted">${siteText("buttons.linkedin")}</span><a href="${html(contact.linkedin)}" ${newTab}>${shortUrl(contact.linkedin)}${newTabNote}</a></div></li>
            <li>${icons.github}<div><span class="muted">${siteText("buttons.github")}</span><a href="${html(contact.github)}" ${newTab}>${shortUrl(contact.github)}${newTabNote}</a></div></li>
${moreLinks.map((link) => `            <li>${icons.link}<div><span class="muted">${html(link.label)}</span><a href="${html(link.address)}" ${newTab}>${shortUrl(link.address)}${newTabNote}</a></div></li>\n`).join("")}`,
    form_button: siteText(formAddress ? "contact_form.send_button" : "contact_form.button"),
    form_note: siteText(formAddress ? "contact_form.send_note" : "contact_form.note"),
    form: `        <form class="contact-form" data-endpoint="${html(formAddress)}" data-email="${email}" data-messages="${html(JSON.stringify(messages))}" novalidate>\n`,
    headline: `          <p class="lead">${html(profile.headline)}</p>\n`,
    facts: `          <div><dt>${siteText("home.location")}</dt><dd>${html(profile.location)}</dd></div>
          <div><dt>${siteText("home.degree")}</dt><dd>${html(profile.degree)}</dd></div>
          <div><dt>${siteText("home.looking_for")}</dt><dd>${html(profile.looking_for)}</dd></div>
`,
    about: texts(profile.about)
      .map((text, index) => `          <p${when(index === 0, ' class="large"')}>${html(text)}</p>\n`)
      .join(""),
    main_projects: mainProjects.map(mainProject).join(""),
    more_projects: when(
      moreProjects.length,
      `        <h3 class="more-title">${siteText("home.more_projects")}</h3>
        <ul class="more">
${moreProjects.map(moreProject).join("")}        </ul>
`
    ),
    skills: skillRows,
    experience: experience.map(entry).join(""),
    education: education.map(entry).join(""),
  },
  "resume.html": {
    nav: navigation("index.html", "resume.html", "resume"),
    footer_links: footerLinks("resume.html"),
    role: `<span class="role-title">${roles[0]}</span>${when(roles.length > 1, ` <span class="role-stack">${roles.slice(1).join(", ")}</span>`)}`,
    photo: portrait,
    pdf_name: `${html(clean(profile.name).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, ""))}-Resume.pdf`,
    contact: `            <li class="resume-email"><a href="mailto:${email}">${email}</a></li>
            <li><a href="${html(contact.github)}">${shortUrl(contact.github)}</a></li>
`,
    summary: `        <p>${html(profile.resume_summary)}</p>\n`,
    skills: skillRows,
    main_projects: mainProjects.map(resumeProject).join(""),
    experience: experience.map(resumeEntry).join(""),
    education: education.map(resumeEntry).join(""),
    activities: `        <p>${html(profile.activities)}</p>\n`,
  },
  "404.html": {
    base: BASE,
    nav: navigation(BASE, `${BASE}resume.html`),
    footer_links: footerLinks(`${BASE}resume.html`),
    projects_button: when(sections.includes("projects"), `      <a class="button" href="${BASE}#projects">${siteText("buttons.projects")}</a>\n`),
  },
};

function render(file, values) {
  const text = readFileSync(join(root, "templates", file), "utf8").replace(/\r\n/g, "\n");
  const shown = text.replace(/<!-- if:(\w+) -->\n([\s\S]*?)<!-- \/if:\1 -->\n/g, (_, key, part) => (values[key] ? part : ""));
  return shown.replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
    if (key.startsWith("texts.")) return siteText(key.slice(6));
    const value = values[key] ?? shared[key];
    if (value === undefined) throw new Error(`templates/${file}: unknown value "${key}"`);
    return value;
  });
}

function orderSections(page, order) {
  const parts = {};
  const pattern = /<!-- section:(\w+) -->\n([\s\S]*?)<!-- \/section:\1 -->\n/g;
  let placed = false;
  for (const [, id, content] of page.matchAll(pattern)) parts[id] = content;
  return page.replace(pattern, () => {
    if (placed) return "";
    placed = true;
    return order.map((id) => parts[id]).join("\n");
  });
}

const output = new Map();
output.set("index.html", orderSections(render("home.html", pages["index.html"]), sections));
output.set("resume.html", orderSections(render("resume.html", pages["resume.html"]), resumeSections));
output.set("404.html", render("404.html", pages["404.html"]));
output.set("favicon.svg", render("favicon.svg", {}));

const linkedPages = [...new Set(mainProjects.map((project) => clean(project.page)).filter(Boolean))];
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
    nav: navigation("../index.html", "../resume.html", "projects"),
    footer_links: footerLinks("../resume.html"),
    all_projects: sections.includes("projects") ? "../index.html#projects" : "../index.html",
    contact_link: sections.includes("contact") ? "../index.html#contact" : `mailto:${email}`,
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
        <h2>${siteText("project_page.decisions")}</h2>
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
        <h2>${siteText("project_page.limits")}</h2>
        <ul class="case-limits">
${limits.map((text) => `          <li>${rich(text)}</li>\n`).join("")}        </ul>
      </div>
    </section>

`
    ),
    next: when(
      next !== page,
      `        <a class="button" href="${next.slug}.html">${siteText("project_page.next")}: ${html(next.title)}</a>\n`
    ),
  };
  return render("project.html", values);
}

orderedPages.forEach((page, index) => output.set(`projects/${page.slug}.html`, projectPage(page, index)));

const addresses = ["", "resume.html", ...orderedPages.map((page) => `projects/${page.slug}.html`)];
output.set(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((address) => `  <url><loc>${SITE_URL}${address}</loc></url>\n`).join("")}</urlset>
`
);

function theme(selector, main, hover, text, diagram) {
  return `${selector} { --accent: ${main}; --accent-hover: ${hover}; --accent-text: ${text}; --diagram: ${diagram}; }\n`;
}
const readable = (background) => (contrast("#ffffff", background) >= contrast("#10203a", background) ? "#ffffff" : "#10203a");
let styles = "";
if (colour !== "#1c3d6e") {
  const values = [colour, mix(colour, "#000000", 0.25), readable(colour), mix(colour, "#ffffff", 0.92)];
  styles += theme(":root", ...values) + `@media print { ${theme(':root[data-theme="dark"]', ...values).trim()} }\n`;
}
if (colourDark !== "#a3c2ee") {
  const values = [colourDark, mix(colourDark, "#ffffff", 0.35), readable(colourDark), "#151c27"];
  styles += `@media screen { ${theme(':root[data-theme="dark"]', ...values).trim()} }\n`;
}
const [radius, radiusSmall, radiusInner] = CORNERS[clean(design.corners)];
if (radius !== 8) styles += `:root { --radius: ${radius}px; --radius-small: ${radiusSmall}px; --radius-inner: ${radiusInner}px; }\n`;

stopOnProblems();

const site = join(root, "_site");
rmSync(site, { recursive: true, force: true });
mkdirSync(join(site, "projects"), { recursive: true });
for (const folder of SITE_FOLDERS) cpSync(join(root, folder), join(site, folder), { recursive: true });
for (const [file, content] of output) writeFileSync(join(site, file), content);
if (styles) writeFileSync(join(site, "css", "style.css"), readFileSync(join(root, "css", "style.css"), "utf8") + "\n" + styles);
console.log(`Built the home page, the résumé and ${orderedPages.length} project pages in _site.`);
