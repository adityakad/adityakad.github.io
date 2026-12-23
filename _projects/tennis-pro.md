---
title: "Tennis Pro"
description: "Real ATP and WTA rankings, results and rivalries, set in a 3D stadium where you can climb the top ten yourself. An ASP.NET Core 10 API with integration tests, a React and three.js frontend, and a pipeline that deploys only when every check passes."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance"
order: 1.5
image: /assets/img/projects/tennis-pro-social.jpg
stack: [C#, ASP.NET Core 10, EF Core, SQLite, React, three.js, Vite, xUnit, Docker, Render, GitHub Actions]
links:
  - label: "Live demo"
    url: "https://tennis-pro-vluk.onrender.com"
  - label: "API docs"
    url: "https://tennis-pro-api.onrender.com/swagger"
  - label: "Source"
    url: "https://github.com/adityakad/tennis-pro"
demo_note: "The server naps when nobody visits. The site opens with saved results and switches to live ones when it wakes, within a minute."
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
a production service: real data, documented endpoints, tests and a repeatable deploy. Then I wanted
people to enjoy using it, so the whole site became a tennis court.

## The site is the court

{% include clip.html src="tennis-pro-courts.mp4" poster="tennis-pro-courts.webp" w=1120 h=630 alt="The Tennis Pro home page: two rackets rally in a full stadium while the court changes from clay to a floodlit hard court, to grass, and back" caption="Pick clay, hard or grass and the new court spreads out from the ball. The rest of the site changes with it." %}

- **Two tours, net to net:** the men's and women's top tens stand as towers of ranking points on
  either side of the net.
- **Rivalries:** every meeting is a shot over the net. It leaves the winner's racket and bounces the
  way that surface makes a ball bounce.
- **The four Grand Slams:** scroll through the latest champions, from golden-hour clay to a night
  session to striped grass.
- **Take the racket:** win a rally against each of the real top ten, from No. 10 up to No. 1. The
  winning shot gets a slow-motion line call, measured to the millimetre.

{% include shot.html src="tennis-pro-game.webp" w=1600 h=1000 alt="The game: your racket at the baseline of a clay court as the ball arrives, with the top ten listed beside it" caption="The climb starts at No. 10. Mouse, finger or arrow keys." %}

## How it fits together

{% include flow.html id="tennis-pro-system" %}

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
- **Frontend:** React with every filter kept in the URL, so any view can be shared as a link. Player
  search works from the keyboard, and saved results show at once while the free server wakes up.

## Making the stadium quick

{% include shot.html src="tennis-pro-towers.webp" w=1600 h=1000 alt="The men's and women's top tens as towers of ranking points facing each other across the net, with Sinner and Sabalenka tallest" caption="Each tower is a player's ranking points. Point at a name and its tower lights up." %}

- **One scene for the whole page.** The camera moves between seats as you scroll, so nothing reloads.
  More than 6,000 spectators, or 4,000 on a phone, are drawn in a single call.
- **It never holds up the page.** three.js loads once the page is ready. Without 3D you get a
  painted court, and with reduced motion you get still pictures.
- **It looks after slow machines.** If it falls behind, it draws fewer pixels, checks whether that
  helped, and gives them back if it didn't.
- **The ball is tested.** A script plays rallies on all three surfaces and fails the build if a shot
  ever hits the net.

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

{% include shot.html src="tennis-pro-h2h.webp" w=1600 h=1000 alt="Tennis Pro head-to-head page: Sinner 3, Alcaraz 4, with each match drawn as a shot over the net and coloured by surface" caption="A rivalry as seven shots over the net, coloured by surface." %}

## From push to production

{% include flow.html id="tennis-pro-pipeline" %}

- The **smoke test** starts the freshly built image and checks that it's healthy, has its data,
  serves the docs, refuses writes when no admin key is set, and doesn't run as root.
- **No deploy secrets:** there are no SSH keys or registry passwords to store. Publishing uses the
  short-lived token GitHub issues for each run.

## Something I learned

When the page made two identical requests at once and the browser cancelled the first, the second
failed with a 500. The output cache's request locking made the second wait on the first, so it
inherited the cancellation. I turned off locking for those routes and answered client aborts with a
499 instead of logging them as server errors.
