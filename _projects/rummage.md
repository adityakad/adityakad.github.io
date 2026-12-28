---
title: "Rummage"
description: "A shop search over 20,167 real products. It fixes typos, understands what you mean, and takes a photo or a drawing too. Everything in the shop is an X-ray until you find it."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance. It follows on from the product search I worked on at HeyBobo.ai, but all of the code and data are new."
order: 1.8
image: /assets/img/city/rummage-social.jpg
links:
  - label: "Live demo"
    url: "https://rummage-qriu.onrender.com"
  - label: "Source"
    url: "https://github.com/adityakad/rummage"
demo_note: true
stack: [Python, ONNX Runtime, CLIP, MiniLM, BM25, FastAPI, JavaScript, WebGL, pytest, GitHub Actions]
highlights:
  - value: "64%"
    label: of real searches answered in the first ten, up from 55%
  - value: "62%"
    label: still answered with a typo in them, up from 37%
  - value: "20,167"
    label: real products, searched in about 0.05 seconds
---

## The problem

The [product search]({{ '/projects/visual-search/' | relative_url }}) I'd worked on before mixed 40% meaning, 30%
spelling and 30% keywords. Nobody had ever checked whether that mix was right. So this time I set the exam first,
then built something to pass it.

{% include shot.html src="rummage-scan.webp" w=1440 h=900 alt="Rummage halfway through a search for lapm for my desk, read as lamp. A blue scanner line crosses a heap of see-through orange, green and blue X-rays, and the lamps it has passed have turned into real ones" caption="The shop is a heap of X-rays. Search, and a scanner line turns what you asked for into the real thing." %}

## The exam

Amazon has published real shoppers' searches, with people's verdicts on which products were right. 634 of its test
searches have a right answer in this shop. This is how often it's in the first ten:

| | As people typed them | With one typo added |
|---|---|---|
| Old recipe | 55% | 37% |
| Keywords only | 58% | 32% |
| Meaning only | 56% | 33% |
| **Rummage** | **64%** | **62%** |

The old recipe did worse than plain keywords. I tuned Rummage on separate practice searches and only used the test
searches to report. The scores are minimums, because a good answer nobody judged counts as a miss.

## How it works

Three judges mark every product, and the marks are added up. Send one out and see who wins:

{% include flows/rummage.html %}

These are real searches and real marks. Each winner is the best of all 20,167 products, not only of the five shown.

- **Typos go first.** The fixer weighs how easy a slip is to make against how common each word is, and which words
  usually go together. If it changes something, the page says so and lets you insist.
- **Photos skip the words.** The model that judges looks puts photos and words in the same space, so a photo can be
  the search. It also does "like this, but red".
- **It has to fit in 512 MB.** That's all the free server has, so both models are shrunk and run on an ordinary processor.

## What's real

- **Real:** the products, their photos and the shoppers' searches. Nothing is for sale.
- **Good at:** a tilted, dim, blurry copy of a shop photo. The right product is in the first ten 93% of the time.
- **Not so good at:** a completely different photo of the same product, which makes the first ten 46% of the time.
- **Weakest at:** drawings. On my own 24 doodles it named the thing first time in about 6 out of 10.

Products and photos come from [Amazon Berkeley Objects](https://amazon-berkeley-objects.s3.amazonaws.com/index.html)
by Amazon.com, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with credit to Matthieu Guillaumin, Thomas
Dideriksen, Kenan Deng, Himanshu Arora, Jasmine Collins and Jitendra Malik. I removed the backgrounds and made the X-rays.
