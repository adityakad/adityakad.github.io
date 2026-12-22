---
title: "Tennis Pro"
description: "Full-stack ATP and WTA stats app: rankings, player profiles, results and head-to-heads on real tour data. ASP.NET Core 10 API with EF Core, Swagger and integration tests, a React frontend, and a pipeline that deploys only when every check passes."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance"
order: 1.5
featured: true
image: /assets/img/projects/tennis-pro-social.jpg
card_image: /assets/img/projects/tennis-pro-card.webp
card_alt: "Tennis Pro home page with rankings and tour stats"
stack: [C#, ASP.NET Core 10, EF Core, SQLite, React, Vite, xUnit, Docker, Render, GitHub Actions]
links:
  - label: "Live demo"
    url: "https://tennis-pro-vluk.onrender.com"
  - label: "API docs"
    url: "https://tennis-pro-api.onrender.com/swagger"
  - label: "Source"
    url: "https://github.com/adityakad/tennis-pro"
demo_note: true
highlights:
  - value: "6,700+"
    label: real tour matches, 2025–26
  - value: "25"
    label: integration tests in CI
  - value: "400"
    label: top-200 ATP and WTA players
---

## The problem

This started as two separate repos: a small ASP.NET API with hard-coded, out-of-date rankings and a
React page that listed them. I rebuilt both into one project that answers real questions: who's
ranked where, how a player does on each surface, and who leads a rivalry. The aim was to run it like
a production service: real data, documented endpoints, tests and a repeatable deploy.

## How it fits together

```
 CSV dataset --> build_seed.py --> seed JSON (in repo)
                                         | loaded on start
 ┌──────────────────┐  fetch  ┌──────────v──────────────┐
 │ React + Vite     │ ------> │ ASP.NET Core 10 API     │
 │ static site      │         │ controllers -> EF Core  │
 │ (Render)         │         │ SQLite + output cache   │
 └──────────────────┘         │ (Docker on Render)      │
                              └─────────────────────────┘
```

- **Data:** a Python script turns Jeff Sackmann's open tennis dataset into seed files:
  - the top 200 on each tour at the latest ranking date
  - every 2025–26 match between those players
  - cleaned tournament names

  The API builds its SQLite database from those files on startup, so a deploy always starts from a
  known state.
- **API:** controllers on EF Core cover:
  - paged, searchable rankings
  - player profiles with record, titles, surface win rates and recent form
  - match filters, tournaments with their champions, and head-to-heads

  Match create, update and delete sit behind an API key, compared in constant time. With no key
  configured, writes are switched off.
- **Frontend:** React with every filter kept in the URL, so any view can be shared as a link. It has
  light and dark themes, keyboard-friendly player search, and a "waking up the server" notice for
  the free plan's cold starts.

## Making it production-shaped

- **OpenAPI and Swagger UI** for every endpoint, with RFC 7807 problem responses for errors and
  validation.
- **Output caching** with tag-based eviction, so a write shows up immediately.
- **Per-IP rate limiting**, a `/health` check wired to Render, and CORS read from configuration.
- **25 xUnit integration tests** run the real app with `WebApplicationFactory` against a throwaway
  SQLite database. They check things like "a player's wins plus losses equals their match count" and
  "a new match appears straight away".
- A **multi-stage Docker image** that runs as a non-root user.
- **One Render Blueprint** creates both services.

{% include shot.html src="tennis-pro-h2h.webp" w=1520 h=1164 alt="Tennis Pro head-to-head page showing Sinner against Alcaraz, split by surface" caption="The head-to-head page, split by surface." %}

## From push to production

```
 push to main
      |
      v
 API tests + web lint and build
      |
      v
 build API image --> smoke test --> publish to GHCR
                                         |
                                         v
                       all checks pass: Render deploys
```

- The **smoke test** starts the freshly built image and checks that it's healthy, has its data,
  serves the docs, refuses writes when no admin key is set, and doesn't run as root.
- The **image that passed** is the one published, tagged with its commit SHA, so any version can be
  pulled and run again.
- **Render waits for the checks**, then builds from the same commit. A failing test stops the deploy.
- **No deploy secrets:** there are no SSH keys or registry passwords to store. Publishing uses the
  short-lived token GitHub issues for each run.

## Something I learned

When the page made two identical requests at once and the browser cancelled the first, the second
failed with a 500. The output cache's request locking made the second wait on the first, so it
inherited the cancellation. I turned off locking for those routes and answered client aborts with a
499 instead of logging them as server errors.
