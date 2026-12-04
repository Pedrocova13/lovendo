# Product

## Platform

web

## Stack

Static HTML/CSS/vanilla JS on Cloudflare Pages; one Pages Function (`functions/api/[[path]].js`); D1 for daily counters; Workers AI (`@cf/google/gemma-4-26b-a4b-it`); Turnstile.

## Users

Anyone in Chile who wants to sell a used thing and doesn't know how to write the ad or what price to ask. Includes older people and people who aren't comfortable with technology. Mostly on a phone, often on mobile data, standing next to the object they want to sell.

## Product Purpose

Turn 1–4 photos of an object into a ready-to-paste listing: short title, honest description in Chilean Spanish, and an estimated price range in CLP, plus links to compare prices and publish on MercadoLibre, Facebook Marketplace and Yapo.

## Positioning

Free, no account, nothing stored. It writes the ad; it doesn't sell for you and doesn't host listings.

## Operating Context

One task, a few minutes, one hand on the phone. Outdoors or indoors, varied light. Users may be slow readers or have lower vision.

## Capabilities and Constraints

- Daily shared AI quota (10.000 neurons/day free); per-person limit 8 analyses/day; global stop at 9.000 neurons with a clear "vuelve mañana".
- The AI must not invent what it can't see (capacity, size, year); missing data becomes a field to complete.
- Refuses prohibited items (weapons, drugs, prescription medicine, live animals, documents).
- Price is always labeled as an estimate.

## Brand Commitments

- Name: Lovendo. Copy in Chilean Spanish, plain, warm, not salesy, never sounding like AI.
- Visual direction chosen by the user: "Papel y nogal" — warm paper ground, dark brown ink, walnut actions, green for price; serif headings (Source Serif 4), Libre Franklin text.

## Evidence on Hand

No logo, no photos, no testimonials. Model comparison data (2026-12-04) in the design spec.

## Product Principles

1. Honest over impressive: never inflate the object or the price.
2. One clear next step on every state.
3. Readable by a 70-year-old on a small phone.
4. Nothing the user sends is kept.

## Accessibility & Inclusion

WCAG 2.2 AA minimum, body text ≥ 18px, touch targets ≥ 48px, full keyboard use, visible focus, reduced-motion respected, errors in plain language next to the control.
