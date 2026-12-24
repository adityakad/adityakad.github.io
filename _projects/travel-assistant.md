---
title: "Detour"
description: "A trip planner that expects you to change your mind. Three AI agents find flights, a place to stay and things to do. When you change something, only the parts it affects are redone."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance. It grew out of a travel assistant I built at work."
order: 1
play: "Change a trip"
image: /assets/img/city/travel-assistant-social.jpg
links:
  - label: "Live demo"
    url: "https://detour-cqyb.onrender.com"
  - label: "Source"
    url: "https://github.com/adityakad/detour"
demo_note: true
stack: [Python, LangGraph, Gemini, FastAPI, Pydantic, JavaScript, pytest, GitHub Actions]
highlights:
  - value: "37 of 40"
    label: new conversations understood first try
  - value: "3"
    label: agents, woken only when needed
  - value: "498"
    label: automatic checks
---

## The problem

Trip planners are good at the first answer and bad at the second message. An earlier version of this one was
asked for Goa, then "actually let's go to Jaipur". It came back with flights to Jaipur and a day plan for Goa.

The cause was a list of special cases: *if the date changed, search flights again*. Any case nobody had
thought of left something out of date on the screen.

## How it works

{% include flow.html id="travel-assistant" %}

Detour has no such list. Every result keeps a note of the details it was made for, and after each message the
new trip is compared with those notes. If a detail is different, that agent works again. If not, its answer
stays. The whole idea is one file of about 60 lines.

{% include shot.html src="detour-board.webp" w=1600 h=1000 alt="Detour after a change of plan: a split-flap board marks the stay as redone, and the flights and days as kept" caption="After \"hotels under 2200 a night\". The board says what was redone and what was kept." %}

- **AI reads, code decides.** Gemini turns a message into trip details, and never chooses which agents run.
  Without a key, or when Gemini is slow, built-in rules read the message instead.
- **The days follow the flights.** Land at 22:40 and nothing is planned for that evening.
- **No accidental bookings.** Booking needs a plain "yes", and the AI isn't allowed to guess one. If anything
  has changed since the question, it asks again.

## How well does it understand people?

It was scored on conversations with known right answers. One wrong detail anywhere fails the whole
conversation. Each set was new, and scored once before any fixes based on it:

| First try | Built-in rules | Gemini |
|---|---|---|
| Set 2 | 38 of 54 | 43 of 54 |
| Set 3 | 27 of 40 | **37 of 40** |

Set 1 only tested the rules, which got 28 of 49. After set 2 I found that Gemini nearly always had the details right, but
in 27 of 100 opening messages it left out *what* the visitor wanted, so no agent woke up. Now the rules fill
in anything it leaves blank.

Forty conversations is a small test, and they came from this project, so real travellers may score it lower.

## What's real

- **Real:** 13 cities, with their sights, neighbourhoods, distances and time zones.
- **Made up:** the airlines, flights, hotels and prices. I set the price levels by comparing with real searches.
- **Pretend:** the bookings. No money moves.

The trip at the top of this page is a smaller version that runs in your browser and matches words instead of
using Gemini.

## Where it began

At HeyBobo.ai I built a travel assistant in LangGraph that used live Google Flights results through SerpAPI and
kept saved plans in MongoDB. It ranked flights on price, time, stops and carbon. It started as separate
services for flights, hotels and planning, and I merged them into one FastAPI process so the agents could
run side by side without calling each other over HTTP.

Detour keeps that shape. The code is new, written from scratch around the one thing the first version got wrong.
