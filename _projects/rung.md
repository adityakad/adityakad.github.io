---
title: "Rung"
description: "A habit game on a snakes and ladders board, shared with 2,999 simulated players. Keep your habits and you climb. Skip them and a snake eats you. Then try to cheat."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance. It began as a game I worked on with a team at HeyBobo.ai. This version is new code."
order: 1.7
image: /assets/img/city/rung-social.jpg
links:
  - label: "Live demo"
    url: "https://rung-xvi0.onrender.com"
  - label: "Source"
    url: "https://github.com/adityakad/rung"
demo_note: true
stack: [Python, FastAPI, SQLite, JavaScript, Canvas, pytest, GitHub Actions]
highlights:
  - value: "1 of 200"
    label: clicks on the same gift gets paid
  - value: "2,999"
    label: simulated players who follow your rules
  - value: "68"
    label: automatic checks
---

## The problem

A habit game runs on points, so the points have to be right. The team version I went back to looked fine when
you played it normally. It had three bugs that only showed up when I tried to break it.

{% include shot.html src="rung-board.webp" w=1440 h=900 alt="Rung on a Sunday night: crowds climb the ladders of a five-colour snakes and ladders board while four snakes swallow the players who fell behind. Beside it are three habit stamps, a row of streak gifts, a bingo card and a leaderboard" caption="Sunday night. The top five of every group climb a ladder, and the bottom five meet a snake." %}

## Cheating, before and after

The live version has a button for each of these. It attacks the old logic and a copy of your own game, on the server:

| What you do | Team version | Rung |
|---|---|---|
| Claim one 7-day streak 70 times | 2,450 points | **245** |
| Click a 15-point gift 200 times, 20 at once | 200 to 300 points | **15** |
| End the week twice | 2,400 of 3,000 players wrongly dropped | **nobody** |

The old side is a small rewrite of the original's steps, not its code. In the first two, both versions get the
same 2 ms pause for every trip to the database, as if it were on another machine. How much the clicking pays
varies from run to run.

## How it works

{% include flow.html id="rung" %}

The old version read your points, added 15 and wrote them back. Twenty clicks could all read before any of them
wrote, so all twenty could get paid. Rung never edits points. Each payment is a new line in a ledger, and its key says
*who, for what, and which one*. A second line with the same key can't exist, so 200 clicks end up the same as one.

- **The database keeps the rules too.** It refuses to change or delete a line, to pay for any day but today, or
  to skip a day. A mistake in my Python can't get past that.
- **A week ends all at once, or not at all.** Ranking 3,000 players, moving them and dealing new groups is one
  step. One of the tests crashes it halfway and checks that nothing changed.
- **It checks its own books.** An audit adds up the whole ledger again and compares it with the totals on screen.

## What's real

- **Real:** the rules, the cheating and the results. Each cheat runs when you press its button.
- **Simulated:** the other 2,999 players. They stamp habits by the same rules as you, and the tests replay some
  of them through the real game to make sure they earned exactly what you would have.
- **Yours alone:** every visitor gets a private practice world, where you control the calendar.
