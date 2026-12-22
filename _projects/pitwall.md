---
title: "PitWall: the F1 rulebook, answered"
description: "Ask a question about the 2026 Formula 1 rules and get an answer that quotes the exact article. If the rules don't cover it, it says so instead of guessing. Tested on 100 questions."
kind: Personal
period: "2026"
role: "Personal project, built with AI assistance"
order: 1.2
featured: true
image: /assets/img/projects/pitwall-social.jpg
card_image: /assets/img/projects/pitwall-card.webp
card_alt: "PitWall's question page, titled Ask the 2026 F1 rulebook"
stack: [Python, RAG, FastAPI, Gemini, Qdrant, BM25, Langfuse, Docker, GitHub Actions]
links:
  - label: "Live demo"
    url: "https://pitwall-r64n.onrender.com"
  - label: "Source"
    url: "https://github.com/adityakad/Pitwall"
  - label: "Eval results"
    url: "https://github.com/adityakad/Pitwall/blob/HEAD/evals/results.md"
demo_note: true
highlights:
  - value: "93%"
    label: of questions answered with the right article cited
  - value: "15 / 15"
    label: off-topic questions refused
  - value: "1,421"
    label: searchable chunks of the rules
---

## The problem

The Formula 1 rules are long, dense and full of cross-references. A general chatbot will answer
questions about them confidently and sometimes wrongly, with no easy way to check. PitWall answers
only from the official FIA documents, and shows the text it relied on.

{% include shot.html src="pitwall-answer.webp" w=1300 h=920 alt="PitWall answering whether drivers must use two dry tyre types, quoting Article B6.3.6" caption="A real answer from the live demo, with the article it came from." %}

## How it works

```
 question
    |
    v
 search the rules        keywords (BM25) + meaning (vectors), merged: top 6
    |
    v
 Gemini                  writes an answer with a word-for-word quote per source
    |
    v
 quote check             is each quote really in that article?
    |
    +--> yes: answer + cited articles
    +--> no:  refuse
```

- **One chunk per article.** The PDFs are split on their own numbering, so a citation points to the
  exact clause, not just a page.
- **Two kinds of search.** Keyword search catches article numbers and exact terms, vector search
  catches questions worded differently, and reciprocal rank fusion merges the two lists.
- **Every quote is checked.** Quotes that aren't in the cited passage are dropped, and an answer
  with no verified quote becomes a refusal.
- **Future rules stay separate.** Changes approved for 2027 are labelled, so they never pass as
  the current rule.

## How I know it works

There are 100 test questions: 85 the rules can answer and 15 they can't. The live setup scores:

| Check | Score |
|---|---|
| Right article in the top 5 results | 94.1% |
| Answered, citing the right article | 92.9% |
| Answer fully backed by the cited text (graded by an AI model) | 94.9% |
| Off-topic questions refused | 100% |

The questions were drafted from the rules by an AI model and then reviewed by a person, so they share
some of the rules' wording. Real questions will probably score a little lower.

A 20-question subset runs in CI on relevant changes, and the build fails if the scores drop too far.

## Decisions backed by numbers

- **No reranker.** Adding one gave no clear gain in answer quality, and it needed about 560 MB of
  memory on a host with 512 MB.
- **Fix small slips, never numbers.** Models sometimes miscopy one word of a long quote. PitWall
  swaps in the rulebook's own text for those, but never when the changed word contains a digit.
- **Cost is tracked.** Each request records its steps, tokens and estimated cost in Langfuse:
  about $0.84 per 1,000 questions at list prices.

PitWall is an independent project and isn't affiliated with the FIA or Formula 1.
