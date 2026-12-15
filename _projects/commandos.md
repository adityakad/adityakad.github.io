---
title: "CommandOS: an AI C-suite"
description: "A management platform where CEO, CHRO and CSO agents turn a company goal into department-level plans, grounded in live market data and the company's own CRM."
kind: Work
period: "2025 – 2026"
org: "InsightBridge"
role: "Contributor on a company project"
order: 4.5
featured: true
stack: [Python, LangGraph, Gemini 2.5 Flash, GPT-4o-mini, FastAPI, MongoDB, Zoho CRM API, Docker]
highlights:
  - value: "3"
    label: executive AI agents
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

CommandOS simulates a leadership team. You give it a high-level directive and three AI executives
work it through:

- **CEO agent** breaks the directive into goals and priorities, using Gemini with Google Search
  grounding so its reasoning reflects real, current market information rather than model memory.
- **CSO agent** produces a strategic analysis of the company: market position, competitors, risks.
- **CHRO agent** maps the work to people, using the Skill Matrix service to find who can do it.

Each agent hands structured output to managers that create department-level tasks, which show up on
separate CEO and employee dashboards.

```
            ┌──────────────────────────────┐
            │  CEO / Employee dashboards   │
            └──────────────┬───────────────┘
                           │ REST
            ┌──────────────▼───────────────┐
            │     FastAPI + orchestrator   │
            └──┬───────────┬────────────┬──┘
               │           │            │
        ┌──────▼──┐  ┌─────▼────┐  ┌────▼─────┐
        │ CEO     │  │ CSO      │  │ CHRO     │   Gemini 2.5 Flash
        │ agent   │  │ agent    │  │ agent    │   + Search grounding
        └──────┬──┘  └─────┬────┘  └────┬─────┘
               │           │            │
        ┌──────▼───────────▼──┐   ┌─────▼──────────┐
        │ Zoho CRM plugin     │   │ Skill Matrix   │
        │ (39 API methods,    │   │ API            │
        │  background sync)   │   │ (GPT-4o-mini)  │
        └─────────────────────┘   └────────────────┘
```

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

## The LangGraph version

A later version runs as a LangGraph workflow. A CEO agent routes each question to CSO, CFO and COO
agents that work in parallel, then combines their reports into one verdict. Department managers
analyse their own Excel data before the COO reports, every verdict is checked against the company's
policies (pass, warn or block), and decisions can become tickets.

## What I learned

Grounding matters more than prompting. The biggest quality jump came from giving agents real inputs
(search results, CRM records, a fixed skill taxonomy) instead of tuning prompts for a model working
from memory.
