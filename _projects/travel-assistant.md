---
title: "Multi-agent travel assistant"
description: "A chat assistant for HeyBobo that plans trips in plain language. A LangGraph router sends each message to flight, hotel and itinerary agents that run in parallel."
kind: Work
period: "2025 – 2026"
org: "HeyBobo.ai (formerly InsightBridge)"
role: "Software Engineer: graph design, flight recommendation agent, backend"
order: 1
featured: true
card_image: /assets/img/projects/travel-assistant.svg
card_alt: "Diagram: a router sends each message to flight, hotel and planner agents, then merges one reply"
stack: [Python, LangGraph, Gemini, FastAPI, SerpAPI, MongoDB, React]
highlights:
  - value: "3"
    label: agents running in parallel
  - value: "Top 5"
    label: ranked flight options
  - value: "1"
    label: process, no inter-service HTTP
---

## The problem

Planning a trip means jumping between flight search, hotel search and a notes app, then starting
over when a date changes. HeyBobo wanted one conversation that handles all of it and remembers
what you said three messages ago.

## How it works

Every message goes through a LangGraph state machine:

```
 user message
      │
 ┌────▼─────────┐   LLM decides which capabilities are needed
 │ Router       │   (flights? hotels? an itinerary? all three?)
 └────┬─────────┘
 ┌────▼─────────┐   LLM pulls out structured params:
 │ Param        │   origin, destination, dates, travellers, budget
 │ extractor    │
 └────┬─────────┘
 ┌────▼─────────┐   notices "actually, make it Goa" mid-conversation
 │ Change       │   and invalidates stale results
 │ detector     │
 └────┬─────────┘
      │ parallel fan-out
 ┌────┼──────────────┐
 ▼    ▼              ▼
Flight Hotel      Planner
agent  agent      agent
 └────┼──────────────┘
 ┌────▼─────────┐
 │ Conversation │   merges results into one reply
 └──────────────┘
```

- **Router node.** An LLM call classifies intent and chooses which agents to run, so "find me
  a hotel" doesn't waste time on flights.
- **Parameter gate.** Agents only run once required fields are present. Otherwise the
  assistant asks a follow-up question instead of guessing.
- **Change detection.** If the user changes the destination or dates mid-conversation,
  the graph detects it and re-runs only the affected agents.
- **Sessions.** Each conversation has a `thread_id`, so multi-turn context survives between requests.

## Flight recommendation agent

I built the flight agent first as a standalone LangGraph service, then folded it into the assistant:

- **Gemini parses natural language** ("cheapest morning flight to Singapore next Friday")
  into a structured search.
- **SerpAPI** fetches live Google Flights results, with HTTP timeouts so a slow upstream
  can't hang the graph.
- **Multi-factor scoring** ranks options on price, duration, number of layovers and carbon
  emissions, and the agent explains its top 5 picks.
- **Caching** stores recommendations so repeat and near-repeat queries return instantly.
  The planner caches its results in MongoDB, with a file fallback.

## Engineering decisions

The first version split flights, hotels and planning into separate microservices. I consolidated them
into **a single FastAPI process** where each capability is a Python module called directly by its graph
node. That removed a layer of HTTP calls, made local development one command, and made the parallel
fan-out a LangGraph feature instead of a networking problem. I also moved legacy modules into an
archive, removed dead code, and added a MongoDB-backed CRUD sub-module so users can save plans.
