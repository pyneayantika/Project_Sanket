/**
 * Ask Sanket preview (ADR-098): what /ask shows when no AI key is configured on the server.
 * Text only; nothing is sent anywhere in this state. The admin steps stay folded away so a
 * visitor sees what the feature does, not a developer instruction.
 */

export const ASK_PREVIEW = {
  stage: "Not switched on here",
  lead: "Ask questions about the results in plain language and get a short answer built from the engine's own totals, with the figures it used.",
  status: {
    title: "Add an API key to enable Ask Sanket",
    text: "This copy of Sanket has no AI provider set up, so questions are switched off. Every other page works as normal.",
  },

  steps: [
    {
      title: "You ask",
      text: "A question about exposure, scores, hotspots, an event or the business case.",
    },
    {
      title: "Sanket sends totals",
      text: "Only district and segment totals from this run, never a loan or policy row.",
    },
    {
      title: "You get an answer",
      text: "A short answer that names the provider and model and shows the totals sent, so you can check the numbers.",
    },
  ],

  data: {
    title: "What leaves the browser",
    sent: {
      label: "Sent with a question",
      items: [
        "District and segment totals: exposure, ΔECL, claims and climate scores",
        "District hazard scores (public climate data)",
        "Group figures and hotspots",
        "The horizon, scenario and methodology version",
      ],
    },
    never: {
      label: "Never sent",
      items: [
        "Loan or policy rows, or any borrower detail",
        "Uploaded files (Your data mode asks before sharing totals)",
        "API keys: they stay on the server",
      ],
    },
  },

  examples: {
    title: "Questions it answers",
    note: "The answers below are examples only, not live engine output. Each links to the page with the live figures.",
  },

  admin: {
    summary: "For the person running this site",
    lines: [
      "Set GROQ_API_KEY on the server (in .env.local for pnpm dev, or the hosting provider's environment variables), then restart or redeploy.",
      "OpenRouter or Gemini keys work as fallbacks. Keys never reach the browser.",
    ],
  },
} as const;

/** Where each illustrative example's live figures are (ids from ASK_ILLUSTRATIVE_EXAMPLES). */
export const ASK_EXAMPLE_LINKS: Readonly<
  Record<string, { href: string; label: string }>
> = {
  ewcrs: { href: "/", label: "Open the Overview" },
  "heat-msme": { href: "/map", label: "Open the Hazard Map" },
  event: { href: "/simulator", label: "Open the Event Simulator" },
};
