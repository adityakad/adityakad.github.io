---
title: "Visual & semantic product search"
description: "Search a fashion catalogue by photo or by meaning. CLIP and ResNet50 embeddings in a FAISS index for \"find similar\", plus MPNet sentence embeddings with TF-IDF for text queries."
kind: Work
period: "2025"
org: "HeyBobo.ai (formerly InsightBridge), Dishoom product"
role: "Software Engineer: model evaluation, indexing pipeline, search APIs"
order: 3
featured: true
card_image: /assets/img/projects/visual-search.svg
card_alt: "Diagram: photos and text queries are encoded, searched and returned as matching products"
stack: [Python, PyTorch, CLIP, ResNet50, FAISS, SentenceTransformers (MPNet), TF-IDF, FastAPI, Flask]
highlights:
  - value: "2"
    label: search modes, image and text
  - value: "FAISS"
    label: vector index for fast lookup
  - value: "Hybrid"
    label: semantic + keyword ranking
---

## The problem

Dishoom aggregated products from many fashion retailers. Shoppers often can't describe what they want
("that kind of sneaker"), and keyword search misses obvious matches when retailers name the same item
differently. We needed search that works on **what a product looks like** and **what a query means**.

## Visual search: "find similar"

```
 offline                                   online
 ───────                                   ──────
 catalogue images                          query image
      │                                         │
 ┌────▼──────────┐                         ┌────▼──────────┐
 │ CLIP / ResNet50│  feature vectors       │ same encoder  │
 │ encoder       ├──────────┐              └────┬──────────┘
 └───────────────┘          │                   │
                      ┌─────▼──────┐  k-NN      │
                      │ FAISS index│◄───────────┘
                      └─────┬──────┘
                            ▼
                    top-k similar products
```

- I compared several encoders (**VGG16, ResNet50 and CLIP**) on real catalogue images. CLIP gave the
  best "same style" matches, and ResNet50 was a strong, cheaper baseline.
- An **offline job** encodes the whole catalogue and builds a **FAISS** index, so a query only needs
  one forward pass and a nearest-neighbour lookup.
- A small web service takes an uploaded photo and returns visually similar products with prices and
  links.

## Semantic text search

- Product titles and descriptions are embedded with **MPNet** (SentenceTransformers).
- Results are ranked with a **hybrid score**: semantic similarity catches "running shoes" ≈
  "sports sneakers", and **TF-IDF** keeps exact brand and model matches at the top.
- I built comparison scripts to evaluate embedding models side by side before choosing MPNet, and
  exposed the search as an API used by the product pages.

## Related work

The same project included **spell correction** for search queries (SymSpell with a fashion
vocabulary), so typos like "addidas snekers" still find results.
