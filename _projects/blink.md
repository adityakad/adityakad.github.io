---
title: "Blink"
description: "Buy now, or wait? Pick one of about 85,000 supermarket products and Blink says whether a lower price is likely to come. Then slide back in time and check if it was right."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance. It follows on from the price prediction I did at HeyBobo.ai, but all of the code and data are new."
order: 1.9
image: /assets/img/city/blink-social.jpg
links:
  - label: "Live demo"
    url: "https://adityakad.github.io/blink-prices/"
  - label: "Source"
    url: "https://github.com/adityakad/blink-prices"
stack: [Python, PyTorch, NumPy, pandas, JavaScript, Canvas, GitHub Actions]
highlights:
  - value: "3.75%"
    label: saved per purchase, on months it had never seen
  - value: "71 million"
    label: daily prices from nine supermarkets
  - value: "0"
    label: servers. Every answer is worked out in advance
---

## The problem

The [price model]({{ '/projects/price-prediction/' | relative_url }}) I'd built before suggested a price to wait for.
Nobody ever checked whether that price came. So this time I wrote the test first.

{% include shot.html src="blink-page.webp" w=1440 h=900 alt="Blink showing a carton of oat milk drawn in black, white and red dots, its price in huge figures, the advice to wait, and a price chart with the cheaper weeks in red" caption="Only black, white and red, like the electronic price labels in shops. When a price changes, the whole label blinks." %}

## The test

You want something today, but you can wait 28 days. If the price falls at least 5%, you buy. If it never does, you pay
whatever it costs on day 28, even if that's more. I fixed those rules first, then tested on 450,261 decisions from July to
November 2026. Blink had only learned from the months before April.

| Advice | Saved per purchase |
|---|---|
| Always buy now | 0% |
| Always wait | 1.30% |
| Best simple rule | 3.31% |
| **Blink** | **3.75%** |
| Knowing the future | 4.64% |

The best simple rule is "wait if waiting paid off on this product before". It's hard to beat, and Blink only beats it by a
little. My old model managed 1.0% to 1.3% on a sample of 600 decisions, where Blink saved 3.4%.

## A month of waiting

Here are 100 people who took the advice on a Monday. Each tag is one person, on the day their price dropped:

{% include flows/blink.html %}

I didn't expect the Thursdays. Across all the data, 82% of price drops land on one, because that's when most of these
shops start their new weekly prices.

## How it works

- **Cleaning came first.** 85 million rows became one price per product per day. Walmart's $2.98 sometimes read $298, which
  happened 120,777 times.
- **It learns from decisions, not prices.** A small network sees 28 clues about a product, such as how long the price has
  stood still and how often waiting has paid off. It then guesses what waiting would save.
- **It can't peek.** An automatic check wipes out the future and makes sure none of the clues change.
- **It updates itself.** Every Saturday GitHub fetches the new prices, works out all the advice again, checks it and publishes
  it. If anything fails, the old page stays up.
- **The packages are drawn by code.** Each one is lit like a solid object, then turned into dots. Its shape is a guess from
  the product's name.

## What to know before trusting it

- **"Wait" is a bet.** About half the time the price just stays the same. It pays off because the drops are big when they come.
- **It was too sure of itself.** In the test, a "75% chance" came true 63% of the time. After a correction it's 69%.
- **The shop matters.** It saved 8.0% at Save-On-Foods and 0.7% at Galleria, where prices hardly move.
- **Prices can be a few days old.** New ones come once a week, and the page shows their date.

Prices come from [Project Hammer](https://www.projecthammer.org/), Jacob Filipp's open database of Canadian grocery prices.
No shop is involved in this.
