# Md. Durjan Babu: portfolio

A developer portfolio with my projects, skills, experience and contact details.

Live site: https://durjanbabu55.github.io/portfolio/

## Features

- Works on phones, tablets and desktops
- Light and dark themes, following the device setting until the visitor chooses one
- Contact form that sends messages through Formspree, or opens the visitor's email app when no form address is set
- Keyboard navigation and labels for screen readers

## Built with

HTML, CSS and JavaScript, with no framework. A small Node script fills the pages from the files in `data/`.

## Run it

Clone the repository, run `node build.mjs` with Node 22 or later, and open `_site/index.html` in a browser.

## Change the content

Sign in at https://app.pagescms.org with the GitHub account that owns the repository, open `portfolio`, edit a form and save. GitHub then builds and publishes the site.

To change it by hand, edit a file in `data/` and run `node build.mjs` to see the result in `_site/`. Then run `node pdf.mjs` to make the résumé PDF; this needs Chrome or Edge.

If a required field is empty, the build stops and the published site stays as it was. The Actions tab shows which field to fill in.

## Files

| Path | Contents |
| --- | --- |
| `data/` | All text, contact details, project pages, own sections, colours, spacing, text size, and the order of sections, buttons and links |
| `templates/` | HTML layout of each page |
| `css/style.css` | Layout, colours and both themes |
| `js/main.js` | Menu, theme switch, copy button, and contact form |
| `images/` | Photo, screenshots and link-preview image |
| `fonts/` | Hanken Grotesk, and Noto Sans Bengali for Bangla text, both under the SIL Open Font License |
| `build.mjs` | Fills the templates from `data/` and writes the site to `_site/` |
| `pdf.mjs` | Prints the built résumé page to `_site/resume.pdf` with Chrome or Edge |
| `.pages.yml` | Forms shown in Pages CMS |
| `.github/workflows/site.yml` | Builds every push and publishes `main` |

GitHub Pages publishes the site from the `main` branch.
