import { inferQuickActionFromLabel, type ActivityQuickAction } from "./quick-actions";
import type { ActivityNature } from "@august/shared";

export type OnboardingSuggestion = {
  originalInput: string;
  suggestedName: string;
  kind: string;
  nature: ActivityNature;
  description: string;
  suggestedActions: ActivityQuickAction[];
};

export type OnboardingExample = {
  id: string;
  name: string;
  subtitle: string;
  latestUpdate: string;
  quickActions: string[];
  confirmedCapabilities: string[];
  openItem?: string;
};

/**
 * Purely in-memory optional examples for new users who want to preview
 * how August works before entering anything personal. Never persisted to DB.
 */
export const OPTIONAL_ONBOARDING_EXAMPLES: OnboardingExample[] = [
  {
    id: "example-os",
    name: "Operating System Project",
    subtitle: "Ongoing software project",
    latestUpdate: "Bootloader works on hardware; keyboard driver under investigation.",
    quickActions: ["Worked on it", "Progress", "Issue"],
    confirmedCapabilities: ["Minimal kernel boots", "Serial console output working"],
    openItem: "Keyboard interrupt handler occasionally drops keys",
  },
  {
    id: "example-language",
    name: "Learning German",
    subtitle: "Irregular self-paced learning",
    latestUpdate: "Practiced everyday phrases for 15 minutes — no streaks or pressure.",
    quickActions: ["Practiced", "Learned something", "Lesson completed"],
    confirmedCapabilities: ["Unit 1 greetings completed", "Present-tense verb patterns"],
  },
  {
    id: "example-career",
    name: "Job Search",
    subtitle: "Applications & interviews",
    latestUpdate: "Submitted 3 applications this week; waiting on responses.",
    quickActions: ["Applied", "Response received", "Interview"],
    confirmedCapabilities: ["Portfolio updated", "First recruiter screen scheduled"],
  },
];

function toTitleCase(input: string): string {
  const minor = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((word, idx) => {
      if (/^[A-Z0-9]{2,}$/.test(word) || /[a-z][A-Z]/.test(word)) return word;
      const lower = word.toLowerCase();
      if (idx > 0 && minor.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * Zero-LLM, zero-pressure onboarding helper (Part 11).
 * Turns a short sentence like "I'm developing an operating system." into a
 * ready-to-accept (or edit/skip) activity suggestion within milliseconds.
 */
export function suggestActivityFromInput(rawInput: string): OnboardingSuggestion | null {
  const cleaned = rawInput.trim().replace(/[.!?]+$/g, "").trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();

  // Learning / studying pattern
  const learnMatch = cleaned.match(
    /^(?:i(?:'m|\s+am)?\s+)?(?:learning|studying|practicing)\s+(.+)$/i,
  );
  if (learnMatch) {
    const topic = learnMatch[1].replace(/^(?:how\s+to\s+|about\s+)/i, "").trim();
    const title = `Learning ${toTitleCase(topic)}`.slice(0, 64);
    return {
      originalInput: rawInput.trim(),
      suggestedName: title,
      kind: "learning",
      nature: "ongoing_activity",
      description: cleaned,
      suggestedActions: ["Practiced", "Learned something", "Lesson completed"].map(
        inferQuickActionFromLabel,
      ),
    };
  }

  // Career / job applications pattern
  if (
    /\b(job\s+search|job\s+hunt|applying\s+(?:for|to)\s+(?:[a-z0-9-]+\s+){0,3}(?:jobs?|roles?|internships?|positions?|companies)|interview\s+prep)\b/i.test(
      lower,
    )
  ) {
    return {
      originalInput: rawInput.trim(),
      suggestedName: /\binternship/i.test(lower) ? "Internship Search" : "Job Search",
      kind: "career",
      nature: "ongoing_activity",
      description: cleaned,
      suggestedActions: ["Applied", "Response received", "Interview"].map(
        inferQuickActionFromLabel,
      ),
    };
  }

  // Markets / trading / investing pattern
  if (/\b(trading|swing\s+trading|investing|stocks?|portfolio|markets?)\b/i.test(lower)) {
    return {
      originalInput: rawInput.trim(),
      suggestedName: /\bswing\s+trading/i.test(lower) ? "Swing Trading" : "Markets & Investing",
      kind: "investing",
      nature: "ongoing_activity",
      description: cleaned,
      suggestedActions: ["Checked", "No trade", "Observation"].map(inferQuickActionFromLabel),
    };
  }

  // Research / competition / exploration pattern
  const researchMatch = cleaned.match(
    /^(?:i(?:'m|\s+am)?\s+)?(?:researching|exploring|preparing\s+for|participating\s+in)\s+(.+)$/i,
  );
  if (researchMatch) {
    const topic = researchMatch[1].replace(/^(?:a|an|the)\s+/i, "").trim();
    return {
      originalInput: rawInput.trim(),
      suggestedName: toTitleCase(topic).slice(0, 64),
      kind: "research",
      nature: "research",
      description: cleaned,
      suggestedActions: ["Research", "Progress", "Note"].map(inferQuickActionFromLabel),
    };
  }

  // Building / developing / creating a project pattern
  // Example: "I'm developing an operating system." -> "Operating System Project"
  const buildMatch = cleaned.match(
    /^(?:i(?:'m|\s+am)?\s+)?(?:building|developing|creating|making|working\s+on|designing|writing)\s+(.+)$/i,
  );
  if (buildMatch) {
    let subject = buildMatch[1].trim();
    const hadIndefiniteArticle = /^(?:a|an)\s+/i.test(subject);
    subject = subject.replace(/^(?:a|an|the|my|our)\s+/i, "").trim();
    const titled = toTitleCase(subject);
    const endsWithProjectWord = /\b(project|app|os|system|engine|tool|site|game|book|blog|library|bot|plugin)\b$/i.test(
      titled,
    );
    const suggestedName = (
      hadIndefiniteArticle && !/\bproject\b$/i.test(titled) && (endsWithProjectWord || titled.split(/\s+/).length <= 3)
        ? `${titled} Project`
        : titled
    ).slice(0, 64);

    return {
      originalInput: rawInput.trim(),
      suggestedName,
      kind: "project",
      nature: "project",
      description: cleaned,
      suggestedActions: ["Worked on it", "Progress", "Issue"].map(inferQuickActionFromLabel),
    };
  }

  // Generic concise activity fallback
  const stripped = cleaned.replace(/^(?:a|an|the|my)\s+/i, "").trim();
  const suggestedName = toTitleCase(stripped).slice(0, 64);
  return {
    originalInput: rawInput.trim(),
    suggestedName: suggestedName || "New Activity",
    kind: "project",
    nature: "ongoing_activity",
    description: cleaned,
    suggestedActions: ["Worked on it", "Progress", "Issue"].map(inferQuickActionFromLabel),
  };
}

export function shouldShowHomeOnboarding(input: {
  loading: boolean;
  requestFailed: boolean;
  sample: boolean;
  activeActivities: number;
  waitingWork: number;
  attentionItems: number;
  progressHighlights: number;
  organization?: {
    state: "empty" | "processing" | "organized" | "failed";
    pendingCount: number;
    failedCount: number;
    hasContext: boolean;
  };
}): boolean {
  if (input.loading || input.requestFailed || input.sample) return false;
  if (input.organization && (
    input.organization.state !== "empty" ||
    input.organization.hasContext ||
    input.organization.pendingCount > 0 ||
    input.organization.failedCount > 0
  )) return false;
  return input.activeActivities === 0 &&
    input.waitingWork === 0 &&
    input.attentionItems === 0 &&
    input.progressHighlights === 0;
}
