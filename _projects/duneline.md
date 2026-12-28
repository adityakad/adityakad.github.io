---
title: "Duneline"
description: "Which Duster? An unofficial guide to the 14 variants of the new Renault Duster, for buyers in Bangalore. Pick one and the 3D car changes to match."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance"
order: 1.95
image: /assets/img/city/duneline-social.jpg
links:
  - label: "Live demo"
    url: "https://adityakad.github.io/duneline/"
  - label: "Source"
    url: "https://github.com/adityakad/duneline"
stack: [React, TypeScript, three.js, GLSL, Blender, Python, Vite, GitHub Actions]
highlights:
  - value: "14"
    label: variants on one price ladder
  - value: "0"
    label: downloaded car models. This one is built from code
  - value: "15"
    label: automatic checks before every publish
---

## The problem

The new Duster comes in 14 variants, with three engines, three gearboxes and a long feature list. Working out what the
next one up really gets you means reading several websites side by side.

{% include shot.html src="duneline-inside.webp" w=1440 h=536 alt="The same red car twice on purple dunes at sunset: once solid, and once with its body drawn as contour lines, showing the seats and the engine" caption="Press “See inside” and the body turns into contour lines, like the dunes around it." %}

## What you can do

- **See every variant on one ladder**, cheapest first, and filter by budget, engine or gearbox.
- **Watch the car change.** Wheels, roof rails, sunroof and fog lamps follow the variant you pick.
- **Compare three at once.** Lights on each car mark what's different.
- **Ask what more money gets you**, between any two variants.

## What's under each badge

A trim keeps everything from the one below, so I think of them as layers of sand. Pick one, and the wind takes the
layers above it:

{% include flows/duneline.html %}

## How it's made

- **"Not listed" isn't "No".** Sources often leave things out. The guide only says "No" when a source does, and an
  automatic check keeps it that way.
- **The car is written, not downloaded.** Python code describes its shapes, and Blender adds the materials and soft shadows.
- **One 3D engine for the whole page.** Every picture of the car comes from it, so comparing three cars doesn't start three.
- **Prices come first.** They show before the 3D has loaded. Phones get a lighter car, and the prices still work
  in browsers without 3D.

## What to know

- **It's unofficial.** Renault didn't make, approve or sponsor it, and it uses no Renault logo or photos.
- **The car is a hand-built likeness**, not an exact model.
- **Prices go out of date.** They were checked on 24 December 2026, and the on-road ones are estimates. Ask a dealer
  before you decide.
- **Not tested on a real phone yet.** On one laptop with basic graphics, the opening scene ran at about 56 frames a second.
