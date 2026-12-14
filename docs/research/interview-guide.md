# Sanket: Discovery Interview Guide

> Purpose: validate the problem, map what already exists (especially NatCat / CAT models), and find a V1 sponsor.
> Format: 30 minutes, one person at a time. Record answers in `interviews.md` (one section per interview). No customer data is collected.

---

## Opening (all interviews, 3 minutes)

- "I'm exploring how climate events affect our lending and insurance books across the group, and what tools would help. I'm not selling anything; I want to understand how you work today."
- Role, team, and which decisions they own.

---

## A. Insurance: risk, actuarial, reinsurance, underwriting

**Existing NatCat / CAT work**
1. Who runs the NatCat / CAT modelling: actuarial, reinsurance, underwriting or risk? Who uses the output?
2. Is it a vendor model, a reinsurer's model or in-house? Which perils and lines does it cover?
3. What are the outputs (AAL, PML, EP curves), how often is it run, and at what granularity (state, district, pincode)?
4. **Does it include future climate scenarios (2030 / 2050), or current / historical climate only?**
5. Does it cover heat, health or crop exposure?

**IRDAI climate risk self-assessment**
6. Who prepares the self-assessment and climate risk management plan? Does NatCat output feed into it?
7. What was the hardest or most manual part last time?
8. What would the board or IRDAI want to see that you can't show today?

**Group view**
9. Has anyone compared insurance exposure with group lending exposure in the same districts?
10. In what format could you share district-level exposure or modelled loss data (e.g., event loss table, AAL by district)?

---

## B. Lending: credit risk, collections, policy

1. Think of the last heatwave, flood or cyclone. Did it affect collections or DPD? How did you find out, and how quickly?
2. Do you have any geography-based rules today (negative pincode lists, field intelligence)? Do they consider weather?
3. How is the ECL management overlay set today? Is climate considered at all?
4. If you had a 7-day or seasonal warning for exposed districts, what would you do differently?
5. Could anonymised DPD30+ by district × segment × month be shared for a backtest? Who would approve it?

---

## C. Finance

1. How are management overlays on ECL decided and defended to auditors?
2. Has climate come up in audit, rating agency or investor conversations?
3. What evidence would you need before using a climate overlay in provisioning?
4. What payback or ROI would justify funding a pilot?

---

## D. Legal / compliance / company secretary

1. Which climate requirements are we tracking (IRDAI CG Regulations 2024, RBI draft framework and NBFC Directions, BRSR Core)?
2. What evidence do regulators or the board ask for today?
3. Any constraints on sharing data across group entities for a combined risk view?

---

## Closing (all interviews)

- "On a scale of 1–5, how painful is this problem for your team today?"
- "If this existed tomorrow, what would you use first?"
- "Who else should I talk to?"
- "Would you be open to a 15-minute demo when the prototype is ready?"

---

## Scoring the evidence

| Signal | Strong | Weak |
|---|---|---|
| Pain | Names a specific past event and its cost | "Interesting, but not a priority" |
| Existing solution | Manual / partial / no forward-looking view | "Our model already does this" |
| Data | Willing to share aggregates | Not possible / no owner |
| Sponsor | Offers to champion or introduce a decision-maker | No follow-up |

MVP gate (RELEASE-PLAN.md §3.7): ≥ 5 interviews, ≥ 3 strong pain signals, NatCat discovery answered, a named sponsor.
