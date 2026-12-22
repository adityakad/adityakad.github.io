---
title: "Contactless heart-rate monitor (rPPG)"
description: "Measures your pulse from an ordinary webcam by tracking tiny colour changes in your skin. Real-time video, deep-learning skin segmentation and FFT signal processing."
kind: Personal
period: "2026"
role: "Built on open-source rPPG research code; adapted, tuned and extended it"
order: 5
featured: false
card_image: /assets/img/projects/rppg.svg
card_alt: "Diagram: webcam video to skin mask, colour signal, FFT and heart rate"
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

```
 webcam ──► frame capture ──► skin segmentation ──► colour signal ──► band-pass ──► FFT ──► BPM
            (process 1)       (LinkNet / face      (mean RGB over     (0.7–4 Hz)    peak
                               landmarks)           skin pixels)                     freq
                                      │
                                      └──► live plot (process 3)
```

- **Region of interest:** a LinkNet segmentation model picks out skin pixels, so hair,
  background and glasses don't add noise. MediaPipe face detection is the lighter alternative.
- **Signal extraction:** I compared the classic **Green-channel** and **POS (plane-orthogonal-to-skin)**
  methods. POS was much more robust to lighting changes and small head movements.
- **Heart rate:** after band-pass filtering to the human heart-rate range, the dominant frequency
  in the FFT gives beats per minute.
- **Real time:** capture, mask processing and live plotting run as **separate processes**,
  with CUDA for the segmentation model, keeping the loop near camera frame rate.

## What I did

I started from open-source rPPG research implementations and turned them into something I could run
live and compare: wiring up the multi-process pipeline, switching between face-detector and
segmentation ROIs, logging per-frame signals to CSV, and comparing Green vs POS output against a
reference pulse reading.
