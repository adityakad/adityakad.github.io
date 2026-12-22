---
title: "Dots to Dialogue: Braille to speech"
description: "Turns a photo of Braille into speech. Published research that compared four neural networks for reading Braille characters; the best reached 97.28% accuracy."
kind: Personal
period: "2024 – 2025"
role: "College project: preprocessing pipeline and CNN classifier"
order: 6
featured: false
card_image: /assets/img/projects/dots-to-dialogue.svg
card_alt: "Diagram: a Braille photo is cleaned up, split into cells, classified and spoken aloud"
stack: [Python, TensorFlow, CNN, OpenCV, gTTS]
highlights:
  - value: "97.28%"
    label: character accuracy (AlexNet)
  - value: "4"
    label: CNN architectures compared
  - value: "Published"
    label: as a research paper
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
- **Text-to-speech** reads the result aloud, in more than one language.

## Results

We compared four CNN architectures for recognising Braille characters: **AlexNet, VGG16, DenseNet121
and ResNet50**. AlexNet did best, with **97.28% accuracy** on a Kaggle dataset. The work was published
as a research paper.

## What I learned

Model accuracy depended far more on clean, consistent input than on the network architecture.
Most of the improvement came from better thresholding and alignment, not from more layers.
