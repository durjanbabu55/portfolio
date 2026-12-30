# Md. Durjan Babu: portfolio

A developer portfolio with my projects, skills, experience and contact details.

Live site: https://durjanbabu55.github.io/portfolio/

## Features

- Works on phones, tablets and desktops
- Light and dark themes, following the device setting until the visitor chooses one
- Contact form that opens the visitor's email app with the message filled in
- Keyboard navigation and labels for screen readers

## Built with

HTML, CSS and JavaScript, with no framework. A small Node script fills the pages from the files in `data/`.

## Run it

Clone the repository and open `index.html` in a browser.

## Change the content

Sign in at https://app.pagescms.org with the GitHub account that owns the repository, open `portfolio`, edit a form and save. GitHub then builds and publishes the site.

To change it by hand, edit a file in `data/` and run `node build.mjs` to see the result. Text between `<!-- data:... -->` comments in the HTML is replaced by the build, so edit it in `data/`.

If a required field is empty, the build stops and the published site stays as it was. The Actions tab shows which field to fill in.

## Files

| Path | Contents |
| --- | --- |
| `index.html` | Home page |
| `data/` | Profile, contact details, skills, projects, experience and education |
| `build.mjs` | Fills the pages from `data/` and copies the site to `_site/` |
| `.pages.yml` | Forms shown in Pages CMS |
| `.github/workflows/site.yml` | Builds every push and publishes `main` |
| `resume.html` | Résumé, laid out to print on one page |
| `projects/` | Project pages, written by the build from `data/project-pages/` |
| `templates/project.html` | Layout of the project pages |
| `css/style.css` | Layout, colours and both themes |
| `js/main.js` | Menu, theme switch, copy and print buttons, and contact form |
| `sitemap.xml` | List of pages for search engines, written by the build |
| `404.html` | Page shown for a wrong address |
| `images/` | Photo and link-preview image |
| `fonts/` | Hanken Grotesk, under the SIL Open Font License |

GitHub Pages publishes the site from the `main` branch.
