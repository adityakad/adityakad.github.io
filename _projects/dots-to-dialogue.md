---
title: "Dots to Dialogue: Braille to speech"
description: "Point a camera at Braille text and hear it read aloud. Image preprocessing, a CNN that recognises Braille cells, and text-to-speech output."
kind: Personal
period: "2024 – 2025"
role: "College project: preprocessing pipeline and CNN classifier"
order: 6
featured: false
stack: [Python, TensorFlow, CNN, OpenCV, Text-to-speech]
---

## The idea

Most printed Braille can only be read by touch, which makes it hard for sighted family members,
teachers and volunteers to help. Dots to Dialogue turns a photo of Braille into text and speech.

## Pipeline

```
 photo ──► preprocessing ──► cell segmentation ──► CNN classifier ──► text ──► text-to-speech
           (grayscale,        (find dot grid,      (one Braille cell      (audio)
            denoise,           crop each cell)       → one character)
            threshold)
```

- **Preprocessing** was the most important part: grayscale conversion, denoising and adaptive
  thresholding so raised dots stand out under uneven lighting, then de-skewing so rows line up.
- **Segmentation** finds the dot grid and crops each six-dot Braille cell.
- A **CNN** classifies each cell into a character, and the characters are joined into words.
- **Text-to-speech** reads the result aloud.

## What I learned

Model accuracy depended far more on clean, consistent input than on the network architecture.
Most of the improvement came from better thresholding and alignment, not from more layers.
