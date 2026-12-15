# adityakad.github.io

Source for my portfolio: **https://adityakad.github.io**

A hand-built Jekyll site (no theme) with a dark developer look, project case studies, and a contact
form. Hosted on GitHub Pages.

## Structure

| Path | What it is |
|---|---|
| `index.html` | Home: hero, selected work, experience, skills, about, contact |
| `projects.html` | All projects, filterable by work / personal |
| `_projects/*.md` | One case study per file; front matter drives the cards |
| `_data/experience.yml` | Experience timeline |
| `_data/skills.yml` | Skill groups |
| `_config.yml` | Name, links, Formspree ID, résumé path, availability line |
| `assets/css/main.css` | All styles |
| `assets/js/main.js` | Nav, typing effect, reveal, filters, contact form |

### Adding a project

Create `_projects/my-project.md`:

```yaml
---
title: My project
description: One or two sentences for the card, page intro and link preview.
kind: Personal        # or Work
period: 2026
role: What I did
order: 7              # position in lists
featured: true        # show on the home page
stack: [Python, FastAPI]
links:
  - label: Live demo
    url: https://example.com
  - label: Source
    url: https://github.com/adityakad/my-project
highlights:           # optional big numbers
  - value: "99%"
    label: uptime
---

Markdown case study here.
```

## Run locally

With Ruby:

```bash
bundle install
bundle exec jekyll serve
```

Or with Docker:

```bash
docker run --rm -v "$PWD:/srv/jekyll" -p 4000:4000 jekyll/jekyll:pages jekyll serve
```

Then open http://localhost:4000.
