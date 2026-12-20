/** Static Q&A shown when no LLM key is configured (not live answers). */
export const ASK_ILLUSTRATIVE_EXAMPLES = [
  {
    id: "ewcrs",
    question:
      "What is our group EWCRS and how much exposure sits in Red districts?",
    answer:
      "Example only: EWCRS might be about 42 with roughly ₹120 crore in Red-band exposure. Open Group Overview for live numbers from the engine.",
  },
  {
    id: "heat-msme",
    question:
      "Which MSME districts are hottest for heat in our 2030 hothouse view?",
    answer:
      "Example only: districts with high heat scores and NBFC_MSME exposure would rank at the top — use the Hazard Map with heat + MSME filter.",
  },
  {
    id: "event",
    question:
      "If we ran the Odisha coast cyclone preset, where would insurance loss concentrate?",
    answer:
      "Example only: general insurance claims would cluster in coastal districts inside the footprint. Run Event Simulator → Odisha coast cyclone for your book.",
  },
] as const;
