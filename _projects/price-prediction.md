---
title: "Ensemble price prediction"
description: "A \"should I buy now?\" engine that suggests a fair price for a product by combining Prophet forecasting, a RandomForest trend model and market rules, each weighted by its own confidence."
kind: Work
period: "2025"
org: "HeyBobo.ai (formerly InsightBridge), Dishoom product"
role: "Software Engineer: model design, feature engineering, API"
order: 4
play: "Build a price yourself"
image: /assets/img/city/price-prediction-social.jpg
stack: [Python, Prophet, scikit-learn, pandas, FastAPI, Pydantic, MongoDB]
highlights:
  - value: "3"
    label: models in the ensemble
  - value: "Confidence"
    label: weighted, not a plain average
  - value: "Fallback"
    label: works with sparse history
---

## The problem

Dishoom tracked prices for the same product across many retailers over time. Users wanted a simple
answer: **what's a good price to wait for?** Price histories are noisy: sales, stock-outs,
retailers entering and leaving. A single model either overreacted to spikes or ignored real drops.

## The approach

Three different "candidates" each propose a price, and each reports how confident it is:

| Candidate | What it does | Where its confidence comes from |
|---|---|---|
| **Prophet forecaster** | Multiplicative seasonality, retailer as an extra regressor | Width of Prophet's prediction interval |
| **ML trend predictor** | RandomForest on engineered recent-trend features | R² of the model on recent data |
| **Market dynamics rules** | Reads volatility, momentum and trend strength | Market state, e.g. high in a clear downtrend |

The final suggestion is a **confidence-weighted average**. In volatile markets the system
deliberately shifts weight toward the more conservative (lower) candidates, because suggesting
a price that's too high is worse for the user than waiting a little longer.

## The version on this page

Prophet and scikit-learn don't run in a browser, so I wrote small stand-ins: a bending trend with a weekly
wave, a forest of 40 shallow trees, and a set of plain rules. They settle it the same way, with a weighted
average that leans low when prices are jumpy.

I tested them on 200 made-up markets with wild swings. The three together missed the next week's lowest
price by about 18% on average. The best one alone missed by about 20%. In calm markets they were within a
few percent.

## Details that mattered

- **Feature engineering:** price relative to MRP, rolling statistics, one-hot retailer
  source, and seasonality only when there is enough history (weekly after ~3 weeks,
  yearly after ~1.5 years).
- **Sparse data:** products with very little history get a statistical fallback built
  from max, mean, median and min prices plus volatility, instead of an error.
- **Explainable output:** the API returns the suggested price alongside max, average, median
  and lowest prices, and a human-readable `suggestion_logic` string saying which models drove
  the answer.
- **Reproducible:** fixed random seeds, so the same input always gives the same suggestion.

## What came next

Nobody ever checked whether the suggested price came. So I later built [Blink]({{ '/projects/blink/' | relative_url }})
on my own, with new code and public data. It's tested on 450,261 real buying decisions.
