---
title: "Dots to Dialogue: Braille to speech"
description: "Turns a photo of Braille into speech. Published research that compared four neural networks for reading Braille characters; the best reached 97.28% accuracy."
kind: Personal
period: "2024 – 2025"
role: "College project: preprocessing pipeline and CNN classifier"
order: 6
play: "Read it by lamplight"
image: /assets/img/city/dots-to-dialogue-social.jpg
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

{% include flow.html id="dots-to-dialogue" %}

The clean-up step mattered most: everything after it depends on seeing the dots clearly.

## Results

We compared four CNN architectures for recognising Braille characters: **AlexNet, VGG16, DenseNet121
and ResNet50**. AlexNet did best, with **97.28% accuracy** on a Kaggle dataset. The work was published
as a research paper.

## The version on this page

The research used a neural network. This page reads a simpler way, so nothing heavy has to download. It evens
out the light, looks for spots that are bright on one side and dark on the other, works out where the lamp
must be, straightens the page and fits the Braille grid. It only ever gets the picture, never your words.

I tried it on 20 short messages, each with the lamp in three places:

| The photo | Pages read perfectly |
|---|---|
| Clean | 60 of 60 |
| Tilted, dim and grainy | 59 of 60 |
| All of that, plus a coffee ring | 22 of 60 |

It reads plain lowercase Braille, letter by letter, from the sheets drawn on this page. It isn't built for
photos of real ones.

## What I learned

Model accuracy depended far more on clean, consistent input than on the network architecture.
Most of the improvement came from better thresholding and alignment, not from more layers.
