// Assistant-reviewed labels for the archived run only. Never used by the engine.
const fs = require("fs");
const read = (name) =>
  JSON.parse(fs.readFileSync(".local/universe-" + name + ".json"));
const main = read("v2");
if (main.length !== 100) throw Error("Finish the main run first");
const failures = {
  1: "The hardware condition became a separate unresolved purchase. Preserve it as a condition unless an independent intention is explicit.",
  2: "The broad franchise is enough. Avoid prompting for a specific edition.",
  4: "The owner was correct but the series did not need clarification. Keep the broad reference.",
  5: "A title-only quote omits the refusal. Expand the evidence and avoid suggesting unsupported alternate formats.",
  6: "The second film remained vague without a question. Require clarification for an unresolved description.",
  7: "Inception was guessed despite two candidates. Keep the unresolved film separate.",
  10: "Tentative self-reflection became a decision. Require explicit commitment evidence.",
  12: "The product was explicit. Do not offer the manufacturer as an alternative.",
  13: "A generic laptop lost its link to the earlier candidate. Retain unresolved prior candidates in context.",
  14: "A previous productivity thought was arbitrarily abandoned. Ask which idea.",
  16: "Learning supplied a strong domain clue. Avoid an unrelated chemistry alternative.",
  18: "There was only one proposed interpretation. Suppress redundant clarification.",
  20: "An unnamed game and sequel were treated as resolved. Ask for the title.",
  23: "An observed problem became an intention to fix it. Preserve the issue without a commitment.",
  24: "The alert issue was detached from Finch. Include recent project issues in retrieval.",
  25: "Obtaining a console became a purchase. Preserve acquisition without guessing payment.",
  29: "Chess was narrowed to a video game. Keep the activity independent of platform.",
  33: "Reading identified the medium. Suppress the unnecessary film choice.",
  34: "The prior reading context was lost. Carry unresolved candidates into retrieval and reuse the book identity.",
  35: "Listening supplied a medium. Reuse the earlier song without prompting for an unrelated format.",
  43: "Two concepts were combined. Require a separate observation for each concept.",
  44: "Confusion was extended to the second concept. Update only the named topic.",
  45: "Understanding was extended to the second concept. Restrict the transition to the named topic.",
  46: "Finch changed type and route. Match existing project IDs before creating another subject.",
  47: "A speculative feature also updated the project. Preserve proposals separately.",
  50: "The search issue was attached only to the website. Track the feature as an independent subject.",
  51: "The search fix was attached only to the website. Resolve the earlier feature issue.",
  53: "A missed ferry lost the place as a navigable subject. Extract both the event and location.",
  60: "One product interpretation was chosen without context. Ask about materially distinct identities.",
  62: "A person was assumed without evidence. Preserve ambiguity.",
  76: "A film became a new movie identity and route. Normalize synonymous types using confirmed IDs.",
  80: "The sale used a different console type from the acquisition. Reuse the original product identity.",
  77: "A launched website became a new software identity. Preserve the original project and launch.",
};
const ambiguous = [3, 6, 7, 14, 15, 17, 20, 21, 57, 59, 60, 62, 63, 64];
const asked = main.flatMap((r, i) =>
  r.facts.some((x) => x.options.length) ? [i + 1] : [],
);
const scores = {
  "Entity identification (including specificity)": [
    7, 13, 14, 20, 24, 29, 43, 44, 45, 50, 51, 53, 60, 62,
  ],
  "Intent including ownership and modality": [1, 10, 14, 23, 25, 47],
  "Proposed collection fit, including unresolved routing": [
    7, 14, 24, 29, 46, 53, 60, 62, 77,
  ],
  "Collection reuse on selected follow-ups": [
    [
      7, 13, 23, 24, 25, 26, 34, 35, 36, 40, 44, 45, 46, 47, 48, 50, 51, 52, 75,
      76, 77, 79, 80,
    ],
    [24, 46, 76, 77],
  ],
  "Entity resolution on selected repeated references": [
    [
      7, 13, 23, 24, 25, 26, 34, 35, 36, 40, 44, 45, 46, 47, 48, 50, 51, 52, 75,
      76, 77, 79, 80,
    ],
    [7, 13, 24, 34, 44, 45, 46, 76, 77, 80],
  ],
  "State transitions on selected sequences": [
    [7, 13, 24, 25, 26, 34, 40, 44, 45, 48, 51, 52, 79, 80],
    [7, 13, 24, 34, 44, 45, 51, 80],
  ],
  "Ambiguity detection": [
    ambiguous,
    ambiguous.filter((i) => !asked.includes(i)),
  ],
};
const unsupported = [1, 7, 10, 14, 23, 25, 29, 44, 45, 47, 60, 62];
const facts = main.flatMap((r) => r.facts);
const lines = [
  "# Universe live evaluation",
  "",
  "Synthetic data only. Assistant review of the archived model outputs, with partial failures counted against the relevant dimension. Proposed paths are scored before clarification. Reuse means a compatible route, independent of whether a prompt blocked membership. Repeated-reference and transition samples use the numbered cases listed in the scorer. These judgments are descriptive, not a statistical accuracy guarantee.",
  "",
  "The benchmark supplies up to eight recent resolved subjects. It does not exercise the production database, semantic retrieval, automatic research or the full weekly review. Cases 1–9 and 25–71 used Gemini 3.5 Flash Lite, 10–24 used 3.1 Flash Lite. Cases 72–100 used 3.5 Flash Lite with the revised clarification schema. The first five exploratory responses and unsuccessful requests are excluded. This is a mixed development run.",
  "",
];
for (const [key, values] of Object.entries(scores)) {
  const [n, bad] = Array.isArray(values[0])
    ? [values[0].length, values[1]]
    : [main.length, values];
  lines.push("- " + key + " — " + (n - bad.length) + "/" + n);
}
const sum = (k) => main.reduce((s, r) => s + r[k], 0);
lines.push(
  "- False clarification — " +
    asked.filter((i) => !ambiguous.includes(i)).length +
    "/" +
    (100 - ambiguous.length) +
    " clear entries.",
  "- Exact quote containment — " +
    main.flatMap((r) => r.facts.filter((x) => r.entry.includes(x.quote)))
      .length +
    "/" +
    facts.length +
    ". Containment does not prove interpretation.",
  "- Suspected unsupported inferences — " +
    unsupported.length +
    "/100 entries under a conservative manual rubric. Cases " +
    unsupported.join(", ") +
    ".",
  "- No automatic searches in the benchmark. Separately, the live public lookup returned both the book and film series for The Hobbit. That smoke check used a simulated cache and no journal data.",
  "- Mean successful call — " +
    (sum("ms") / 100000).toFixed(2) +
    " seconds, " +
    (sum("tokens") / 100).toFixed(2) +
    " reported tokens. One successful organization request per entry. This excludes baseline extraction, retries, failed calls, embeddings, retests and review. Full context can cost more.",
  "- Account isolation was tested separately with two simulated authenticated PostgreSQL users.",
  "",
  "## Cases needing work",
  "",
);
const retest = fs.existsSync(".local/universe-retest.json")
  ? read("retest")
  : [];
const show = (r) =>
  r.failure ||
  r.facts
    .map((f) =>
      [
        f.name,
        f.owner,
        f.intent,
        f.status,
        f.paths.map((p) => p.join("/")).join(", "),
        f.options.length + " options",
      ].join(" · "),
    )
    .join(" / ");
for (const [id, reason] of Object.entries(failures)) {
  const r = main[id - 1],
    retry = retest.find((x) => x.entry === r.entry);
  lines.push(
    "### " + id + " — " + r.entry,
    "",
    "Expected " + [r.subjects, r.intent, r.area].join(" · "),
    "",
    "Returned " + show(r),
    "",
    reason,
    "",
    retry ? "Retest returned " + show(retry) : "No live retest for this case.",
    "",
  );
}
const holdout = fs.existsSync(".local/universe-holdout.json")
  ? read("holdout")
  : [];
lines.push(
  "## Targeted retest",
  "",
  "Six of nine targeted checks improved. The franchise, refusal and book no longer triggered unnecessary questions. The two later learning states were scoped correctly, and the ambiguous name triggered a question. Three remained unresolved. The first two-film extraction failed evidence validation, the follow-up still lacked a clarification, and the video remained a single combined subject. The retest is a shorter sequence, so it does not reproduce identical context.",
  "",
  "## Separate holdout",
  "",
  "All ten returned the requested core subject and intent or a question for the ambiguous name, including the change in understanding across the two accounting entries. This small assistant-authored set was separate from prompt tuning. It is not an independent third-party assessment.",
  "",
  ...holdout.map(
    (r) =>
      "- " +
      r.entry +
      " — expected " +
      r.subjects +
      " / " +
      r.intent +
      " — returned " +
      show(r),
  ),
);
fs.writeFileSync("docs/universe/EVALUATION.md", lines.join("\n") + "\n");
fs.writeFileSync(
  "docs/universe/responses.json",
  JSON.stringify({ main, retest, holdout }, null, 2) + "\n",
);
console.log(lines.slice(6, 19).join("\n"));
