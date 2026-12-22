---
title: "CommandOS: an AI C-suite"
description: "An AI executive team. A CEO agent consults CSO, CFO and COO agents, checks the result against company policies and turns decisions into tickets."
kind: Work
period: "2025 – 2026"
org: "HeyBobo.ai (formerly InsightBridge)"
role: "Contributor on a company project"
order: 4.5
featured: false
card_image: /assets/img/projects/commandos.svg
card_alt: "Diagram: a CEO agent consults CSO, CFO and COO agents, then a policy check, then tickets"
stack: [Python, LangGraph, Gemini 2.5 Flash, GPT-4o-mini, FastAPI, MongoDB, Zoho CRM API, Docker]
highlights:
  - value: "3"
    label: executive agents working in parallel
  - value: "39"
    label: Zoho CRM API methods
  - value: "130+"
    label: skills in the taxonomy
---

## The problem

Small companies don't have a strategy team. Founders set goals like "grow revenue 20% this quarter",
but turning that into who does what, by when, with which people, is slow manual work, and it's
usually done without looking at what the CRM data actually says.

## What it does

CommandOS simulates a leadership team. You ask a business question, and AI executives work it
through as a LangGraph workflow:

- A **CEO agent** decides which executives to consult, then combines their reports into one verdict.
- **CSO, CFO and COO agents** work in parallel on strategy, finance and operations. Department
  managers analyse their own Excel data before the COO reports.
- A **policy check** compares every verdict with the company's rules: pass, warn or block.
- Decisions can become **tickets**, so they turn into work someone owns.

```
                 business question
                        |
                        v
                    CEO agent
                        |
          +-------------+-------------+
          v             v             v
      CSO agent     CFO agent     COO agent <-- department managers
          |             |             |
          +-------------+-------------+
                        v
                   CEO verdict
                        |
                        v
          policy check (pass, warn, block)
                        |
                        v
                     tickets
```

## The first version

An earlier version had CEO, CSO and CHRO agents. It used Gemini with Google Search grounding for
current market information, read the company's CRM, and matched the resulting work to people. The two
services below were built for it.

## Zoho CRM integration

The CRM plugin is its own service: an API client covering 39 Zoho CRM methods (leads,
deals, accounts, contacts, tasks and more), a sync job that keeps a local copy fresh, and a tool layer
so agents can query CRM data mid-reasoning. That way the CEO agent can say "pipeline is thin in
segment X" based on real deals, not guesses.

## Skill Matrix service

A standalone FastAPI service that reads résumés and works out who in the company can do what:

- Parses **PDF, DOCX and scanned files** (OCR via Tesseract), single or as a bulk ZIP upload.
- **GPT-4o-mini extracts skills** against a controlled taxonomy of 130+ skills across 10+
  departments, so "js", "JavaScript" and "ECMAScript" end up as the same skill.
- **Matches people to projects** with synonym lookup plus OpenAI embeddings (cosine similarity),
  then ranks them with a weighted score: **55% skill coverage, 25% proficiency, 20% experience**,
  with proficiency capped by years of experience.
- Tracks availability, so fully-booked people aren't suggested, and exports a five-sheet Excel
  skills matrix.

## What I learned

Grounding matters more than prompting. The biggest quality jump came from giving agents real inputs
(search results, CRM records, a fixed skill taxonomy) instead of tuning prompts for a model working
from memory.
