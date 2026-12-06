# Vehicles — `/vehicle`

**Purpose:** Garage of cars/motorcycles/scooters with registration, insurance, PUC, service and papers.
**Source:** `vehicle-garage.tsx` (189 lines), `needs-attention.tsx`, `lib/vehicles.ts` **[V/I]**.

## Current functionality
- Vehicle model: type, nickname, make/model/variant/year, fuel, colour, plate, specs, `registration`, `ownership`, `insurance`, `puc` (hidden for Electric), `service`, custom fields, `documents[]` with `kind` rc/insurance/puc/invoice/service/other and `expiresOn`, `links` **[V]**.
- Slider/carousel of vehicle cards, plate component, illustration, overview, "Needs attention" (urgent renewals, missing dates, or "All renewals up to date") **[V]**.
- Licence sheet reads the driving-licence from Documents (`getLicence`) **[V]** — one real cross-module link.
- Deep links `?id=`, `?new=1` **[V]**.

## Strengths
Best-in-app renewal logic: EV skips PUC, doc-level expiries merge with field-level ones without duplicates (`getExpiringItems`).

## Problems
Papers are a separate store from Documents; renewals not shown on dashboard.

## Missing
Service-due reminders, odometer/service history timeline, fuel/EMI links, challan lookup (out of scope).

## Recommendations
Feed renewals into dashboard feed; link vehicle ⇄ Documents (RC/insurance) and ⇄ bank account (EMI autopay) via `links`.

## Visual
Strong identity (illustration + plate). Keep tone colors muted per project rules.

## Mobile
Slider is mobile-native; verify swipe vs. page scroll conflict **[I]**.

## Priority / complexity
P1 · S (dashboard), P2 · M (documents unification).
