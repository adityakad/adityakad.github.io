---
title: "Contactless heart-rate monitor (rPPG)"
description: "Measures your pulse from an ordinary webcam by tracking tiny colour changes in your skin. Real-time video, deep-learning skin segmentation and FFT signal processing."
kind: Personal
period: "2026"
role: "Built on open-source rPPG research code; adapted, tuned and extended it"
order: 5
play: "Try it on yourself"
image: /assets/img/city/rppg-social.jpg
stack: [Python, PyTorch, OpenCV, MediaPipe, NumPy, SciPy, CUDA]
highlights:
  - value: "~30 FPS"
    label: real-time on GPU
  - value: "0"
    label: sensors touching the skin
  - value: "FFT"
    label: pulse from the frequency spectrum
---

## The idea

Every heartbeat pushes blood into the skin's capillaries and changes its colour very slightly:
invisible to the eye, but measurable in video. **Remote photoplethysmography (rPPG)** recovers that
signal from a normal camera, which makes heart-rate monitoring possible with no wearable at all.

## Pipeline

{% include flow.html id="rppg" %}

- **Signal extraction:** I compared the classic **Green-channel** and **POS (plane-orthogonal-to-skin)**
  methods. POS was much more robust to lighting changes and small head movements.
- **Real time:** capture, mask processing and live plotting run as **separate processes**,
  with CUDA for the segmentation model, keeping the loop near camera frame rate.

## What I did

I started from open-source rPPG research implementations and turned them into something I could run
live and compare: wiring up the multi-process pipeline, switching between face-detector and
segmentation ROIs, logging per-frame signals to CSV, and comparing Green vs POS output against a
reference pulse reading.

## The version on this page

The mirror above runs a lighter version of the same idea, written for the browser so it works on a phone with no
graphics card. It uses the same **POS** method and the same FFT step. The difference is how it finds your skin: by
colour, inside the oval, instead of with a neural network. It only shows a number when one rhythm stands clearly above
the noise and stays put for a few seconds. In poor light it will say so rather than guess.
