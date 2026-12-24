---
title: "Contactless heart-rate monitor (rPPG)"
description: "Measures your pulse from an ordinary webcam by tracking tiny colour changes in your skin. My own algorithm, tested on hundreds of simulated clips, and it says so when it isn't sure."
kind: Personal
period: "2026"
role: "Started from open-source research code, then wrote my own version from the published papers"
order: 5
play: "Try it on yourself"
image: /assets/img/city/rppg-social.jpg
stack: [Python, NumPy, OpenCV, MediaPipe, JavaScript, pytest]
highlights:
  - value: "99%"
    label: of the readings it showed were right, on simulated clips it had never seen
  - value: "0 of 70"
    label: simulated empty chairs given a pulse
  - value: "0"
    label: sensors touching the skin
---

## The idea

Every heartbeat pushes blood into the skin's capillaries and changes its colour very slightly:
invisible to the eye, but measurable in video. **Remote photoplethysmography (rPPG)** recovers that
signal from a normal camera, which makes heart-rate monitoring possible with no wearable at all.

## How it works

{% include flow.html id="rppg" %}

- **Five patches of skin:** two of forehead, two of cheek and one of chin, each read on its own. A smile or a
  shadow then only spoils one of them.
- **Two ways of listening:** the first is **POS**, a published method that cancels changes in light. The second finds
  the one mix of all patches and colours that keeps only what blood does. It hears weaker pulses, but a flickering
  lamp can fool it, so POS keeps it in check.
- **Knowing when it doesn't know:** a tracker holds a probability for every heart rate from 40 to 200, and one for
  "there's no pulse here". It only shows a number when it's 95% sure.

## What I found in the first version

I started from open-source research code and extended it to run live. Then I reviewed it properly. The biggest problem
wasn't the maths, it was the clock. The code believed the camera sent 30 pictures a second, but my own recordings showed
about 21. At that speed, a true pulse of 70 is reported as 100.

It also showed a heart rate of 42 when nobody was in the picture, and it crashed if your face touched the edge.

So I wrote a new version from the published papers, with tests for each of those mistakes.

## How well it does

I built a simulator that makes the colour signal of a face with a known pulse, in fourteen kinds of room: a dim one, a
fan turning under a lamp, someone talking, a slow computer. Then I gave three versions the same clips.

| | Old Python | Old website | New |
|---|---|---|---|
| Right, overall | 69% | 70% | **85%** |
| Right, when it answered | 68% | 93% | **99%** |
| Off by (beats) | 15.5 | 4.3 | **1.1** |
| Empty chairs fooled | 70 of 70 | 45 of 70 | **0 of 70** |

"Right" means within 5 beats a minute, and "overall" counts every moment it stayed quiet as a miss. It still goes quiet in the hardest rooms: in light from a screen it answers about
a third of the time, and for darker skin about half.

These clips are simulated, not real people. It isn't a medical device.

## The version on this page

The mirror above runs the same algorithm, rewritten in JavaScript. A test checks that both give the same answers. The one
difference is how it finds your face: by skin colour inside the oval, instead of with MediaPipe's face mesh.
