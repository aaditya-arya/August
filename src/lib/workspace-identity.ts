import type { ActivityNature } from "./universe";

export type WorkspaceIconMode = "auto" | "custom" | "none";

export type WorkspaceCoverTheme =
  | "sunrise"
  | "forest"
  | "dusk"
  | "linen"
  | "none"
  | "auto"
  | "art:lake"
  | "art:yoga"
  | "art:film"
  | "art:notebook"
  | "art:build"
  | "art:briefcase"
  | "art:game"
  | "art:telescope"
  | "art:photos";

export type OutlineIconId =
  | "lotus"
  | "leaf"
  | "flame"
  | "book"
  | "briefcase"
  | "trending"
  | "terminal"
  | "mic"
  | "radar"
  | "feather"
  | "dna"
  | "music"
  | "compass"
  | "heart"
  | "layers"
  | "sparkles"
  | "dumbbell"
  | "film"
  | "target"
  | "sun"
  | "globe";

export const OUTLINE_ICON_IDS: readonly OutlineIconId[] = [
  "lotus",
  "leaf",
  "flame",
  "book",
  "briefcase",
  "trending",
  "terminal",
  "mic",
  "radar",
  "feather",
  "dna",
  "music",
  "compass",
  "heart",
  "layers",
  "sparkles",
  "dumbbell",
  "film",
  "target",
  "sun",
  "globe",
] as const;

export const OUTLINE_ICON_LABELS: Record<OutlineIconId, string> = {
  lotus: "Lotus & mindfulness",
  leaf: "Growth & nature",
  flame: "Energy & training",
  book: "Reading & learning",
  briefcase: "Career & work",
  trending: "Markets & trends",
  terminal: "Engineering & code",
  mic: "Voice & audio",
  radar: "Signals & intelligence",
  feather: "Writing & memory",
  dna: "Science & research",
  music: "Music & practice",
  compass: "Exploration & journey",
  heart: "Care & wellbeing",
  layers: "Workspace",
  sparkles: "Ideas & creativity",
  dumbbell: "Strength training",
  film: "Film & media",
  target: "Goals & focus",
  sun: "Morning & rhythm",
  globe: "Languages & world",
};

const OUTLINE_ICON_SET = new Set<string>(OUTLINE_ICON_IDS);

export const WORKSPACE_COVER_THEMES: readonly WorkspaceCoverTheme[] = [
  "sunrise",
  "forest",
  "dusk",
  "linen",
  "none",
  "auto",
  "art:lake",
  "art:yoga",
  "art:film",
  "art:notebook",
  "art:build",
  "art:briefcase",
  "art:game",
  "art:telescope",
  "art:photos",
] as const;

const COVER_THEME_SET = new Set<string>(WORKSPACE_COVER_THEMES);

export type WorkspaceVisualIdentity = {
  recommendedEmoji: string | null;
  suggestedEmojis: string[];
  outlineIcon: OutlineIconId;
  preferOutline: boolean;
};

export type WorkspaceIdentityInput = {
  id?: string;
  name: string;
  description?: string;
  kind?: string;
  nature?: ActivityNature | string;
  paths?: string[][];
  readableSummary?: string;
  currentState?: string;
  icon?: string;
  iconMode?: WorkspaceIconMode;
  outlineIcon?: OutlineIconId | string;
  visualIdentity?: {
    recommendedEmoji: string | null;
    suggestedEmojis: string[];
    outlineIcon: string;
    preferOutline: boolean;
  } | null;
  recurrencePreference?: { frequency: string; flexible: boolean } | null;
};

export type ResolvedWorkspaceIdentity = {
  mode: WorkspaceIconMode;
  activeKind: "emoji" | "outline" | "none";
  emoji: string | null;
  outlineIcon: OutlineIconId;
  recommendedEmoji: string | null;
  suggestedEmojis: string[];
  suggestedOutlines: OutlineIconId[];
  preferOutline: boolean;
};

type GraphemeSegmenter = {
  segment(input: string): Iterable<{ segment: string }>;
};

let cachedSegmenter: GraphemeSegmenter | null | undefined;
function getGraphemeSegmenter(): GraphemeSegmenter | null {
  if (cachedSegmenter !== undefined) return cachedSegmenter;
  try {
    const intlObj = Intl as unknown as {
      Segmenter?: new (
        locale: string,
        opts: { granularity: "grapheme" },
      ) => GraphemeSegmenter;
    };
    if (typeof Intl !== "undefined" && typeof intlObj.Segmenter === "function") {
      cachedSegmenter = new intlObj.Segmenter("en", { granularity: "grapheme" });
    } else {
      cachedSegmenter = null;
    }
  } catch {
    cachedSegmenter = null;
  }
  return cachedSegmenter;
}

const EMOJI_PATTERN = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/**
 * Extracts and validates one complete Unicode emoji grapheme cluster,
 * preserving ZWJ sequences, variation selectors, and skin-tone modifiers.
 */
export function sanitizeSingleEmoji(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!trimmed) return null;

  const seg = getGraphemeSegmenter();
  let first = "";
  if (seg) {
    for (const part of seg.segment(trimmed)) {
      if (part.segment.trim()) {
        first = part.segment.trim();
        break;
      }
    }
  } else {
    first = Array.from(trimmed).slice(0, 8).join("");
  }
  if (!first || first.length > 24) return null;
  if (!EMOJI_PATTERN.test(first)) return null;
  return first;
}

export function sanitizeOutlineIcon(raw: unknown): OutlineIconId | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim().toLowerCase();
  return OUTLINE_ICON_SET.has(clean) ? (clean as OutlineIconId) : null;
}

export function sanitizeIconMode(raw: unknown): WorkspaceIconMode | null {
  if (raw === "auto" || raw === "custom" || raw === "none") return raw;
  return null;
}

export function sanitizeCoverTheme(raw: unknown): WorkspaceCoverTheme | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim().toLowerCase();
  return COVER_THEME_SET.has(clean) ? (clean as WorkspaceCoverTheme) : null;
}

export function sanitizeVisualIdentity(raw: unknown): WorkspaceVisualIdentity | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const recommendedEmoji = sanitizeSingleEmoji(obj.recommendedEmoji);
  const suggestedRaw = Array.isArray(obj.suggestedEmojis) ? obj.suggestedEmojis : [];
  const suggestedEmojis: string[] = [];
  const seen = new Set<string>();
  const addEmoji = (candidate: string | null) => {
    if (!candidate || seen.has(candidate)) return;
    seen.add(candidate);
    suggestedEmojis.push(candidate);
  };
  if (recommendedEmoji) addEmoji(recommendedEmoji);
  for (const item of suggestedRaw) {
    addEmoji(sanitizeSingleEmoji(item));
    if (suggestedEmojis.length >= 12) break;
  }
  const outlineIcon = sanitizeOutlineIcon(obj.outlineIcon) || "layers";
  const preferOutline = obj.preferOutline === true;
  if (!recommendedEmoji && suggestedEmojis.length === 0 && !preferOutline && outlineIcon === "layers") {
    return null;
  }
  return {
    recommendedEmoji,
    suggestedEmojis,
    outlineIcon,
    preferOutline,
  };
}

type ContextualProfile = {
  emojis: string[];
  outlines: OutlineIconId[];
  preferOutline?: boolean;
};

function inferContextualProfile(activity: WorkspaceIdentityInput): ContextualProfile {
  const haystack = [
    activity.name,
    activity.description || "",
    activity.kind || "",
    ...(activity.paths || []).flat(),
    activity.readableSummary || "",
    activity.currentState || "",
  ]
    .join(" ")
    .toLowerCase();

  // Sensitive / serious personal matters -> calm outline icon by default (never trivialize with playful emojis)
  if (
    /\b(grief|bereavement|therapy|depression|anxiety|diagnosis|medical treatment|surgery|hospitalization|legal dispute|divorce|debt recovery|funeral)\b/.test(
      haystack,
    )
  ) {
    return {
      emojis: ["🕯️", "🌿", "🤍", "📓", "🌅", "🧭"],
      outlines: ["heart", "leaf", "compass", "book", "sun"],
      preferOutline: true,
    };
  }

  // Vestibular, physiotherapy, rehabilitation & balance exercises -> calm non-gym identity
  if (/\b(vestibular|physio\w*|rehab\w*|physical therapy|balance exercise|vertigo|dizziness|eye exercise|bppv|mobility therapy)\b/.test(haystack)) {
    return {
      emojis: ["🌀", "🌿", "🕊️", "🤍", "🫧", "🌅", "🍃", "🧘"],
      outlines: ["compass", "leaf", "heart", "sun", "sparkles"],
    };
  }

  // Yoga, meditation, breathwork, mindfulness
  if (/\b(yoga|pranayama|meditat\w*|mindful\w*|breathwork|stretch\w*|surya namaskar|asana)\b/.test(haystack)) {
    return {
      emojis: ["🧘", "🪷", "🌿", "🌅", "🍃", "🕯️", "🌬️", "☀️", "🪴"],
      outlines: ["lotus", "leaf", "sun", "heart", "sparkles"],
    };
  }

  // Voice & gesture operating systems / desktop environments
  if (/\b(voice\s+command\w*|hand\s+gesture\w*|operating\s+system\w*|linux\s+desktop|debian|xfce|wayland|window\s+manager)\b/.test(haystack)) {
    return {
      emojis: ["🖐️", "🎙️", "🖥️", "⚙️", "🧠", "🎛️", "⌨️", "🔧"],
      outlines: ["mic", "terminal", "layers", "compass", "sparkles"],
    };
  }

  // Clinical / biomedical / scientific research competitions
  if (/\b(clinical|trials?|genomics?|biomed\w*|pharma|hospital assessment|research competitions?|biology|chemistry|neuroscience)\b/.test(haystack)) {
    return {
      emojis: ["🧬", "🔬", "🏆", "🧪", "📋", "🩺", "📊", "🔎"],
      outlines: ["dna", "target", "book", "compass", "sparkles"],
    };
  }

  // Personal memory, journaling, notes, knowledge companion
  if (/\b(personal memory|memory app|journal\w*|diary|knowledge base|life continuity|second brain)\b/.test(haystack)) {
    return {
      emojis: ["🪶", "📖", "🌱", "🧠", "🪐", "✨", "📓", "🕯️"],
      outlines: ["feather", "book", "sparkles", "compass", "layers"],
    };
  }

  // Financial intelligence / signal platform / analytics tool
  if (/\b(financial intelligence|market intelligence|signal platform|screener|quant|equity research)\b/.test(haystack)) {
    return {
      emojis: ["📡", "📈", "🔎", "📊", "🛰️", "🧭", "💹", "⚡"],
      outlines: ["radar", "trending", "compass", "target", "layers"],
    };
  }

  // Trading, investing, portfolio, commodities, equities
  if (/\b(swing trad|trading|portfolio|invest\w*|equit\w*|stock|nifty|commodit\w*|broker|watchlist|crypto|finance)\b/.test(haystack)) {
    return {
      emojis: ["📈", "📊", "💹", "🧭", "🔎", "⚖️", "🪙", "📡"],
      outlines: ["trending", "radar", "target", "compass", "layers"],
    };
  }

  // Job search, career, internship, hiring, interviews
  if (/\b(job\s*hunt|job\s*search|career|application|interview|intern\w*|resume|hiring|full-time|placement)\b/.test(haystack)) {
    return {
      emojis: ["💼", "🎯", "📄", "🤝", "📨", "🧭", "🪜", "✨"],
      outlines: ["briefcase", "target", "compass", "layers", "sparkles"],
    };
  }

  // Music & instruments
  if (/\b(guitar|piano|violin|drums|music|singing|vocal|ukulele|cello|flute|songwriting)\b/.test(haystack)) {
    return {
      emojis: ["🎸", "🎵", "🎹", "🎼", "🎧", "🎙️", "✨", "🪶"],
      outlines: ["music", "mic", "sparkles", "heart", "compass"],
    };
  }

  // Running, cycling, walking, swimming, athletics, workout
  if (/\b(run\b|running|jog\w*|marathon|cycling|swim\w*|walk\w*|cardio|calisthenics|workout|gym|strength|lifting|fitness)\b/.test(haystack)) {
    const isStrength = /\b(gym|strength|lifting|weights|dumbbell|calisthenics)\b/.test(haystack);
    return {
      emojis: isStrength
        ? ["🏋️", "💪", "🔥", "⚡", "🎯", "🌿", "🧭", "⏱️"]
        : ["🏃", "🌿", "🌅", "🔥", "⚡", "👟", "🧭", "☀️"],
      outlines: isStrength
        ? ["dumbbell", "flame", "target", "heart", "sun"]
        : ["flame", "sun", "leaf", "heart", "compass"],
    };
  }

  // Languages & speaking practice
  if (/\b(german|spanish|french|japanese|hindi|mandarin|korean|italian|language|vocabulary|duolingo|speaking practice)\b/.test(haystack)) {
    return {
      emojis: ["🌍", "🗣️", "📖", "📝", "✨", "🎧", "🧭", "☕"],
      outlines: ["globe", "book", "mic", "sparkles", "compass"],
    };
  }

  // Reading, books, writing, essays, study, degree, B.Tech
  if (/\b(reading|book|novel|writing|essay|blog|study|course|degree|b\.?tech|university|college|exam|learning)\b/.test(haystack)) {
    return {
      emojis: ["📖", "📚", "🪶", "📝", "🎓", "🌱", "💡", "☕"],
      outlines: ["book", "feather", "sparkles", "compass", "target"],
    };
  }

  // Movies, films, games, anime, entertainment
  if (/\b(movie|film|cinema|game|gaming|anime|series|show|entertainment|watch)\b/.test(haystack)) {
    return {
      emojis: ["🎬", "🎮", "🍿", "🎞️", "🎧", "✨", "🌟", "📺"],
      outlines: ["film", "sparkles", "heart", "compass", "layers"],
    };
  }

  // Cooking, nutrition, sleep, hydration, personal wellness habits
  if (/\b(cook\w*|recipe|nutrition|diet|sleep|hydrat\w*|water|tea|coffee|morning routine|habit)\b/.test(haystack)) {
    return {
      emojis: ["🌿", "🌅", "☕", "🍵", "🥗", "💧", "☀️", "🕯️"],
      outlines: ["leaf", "sun", "heart", "sparkles", "compass"],
    };
  }

  // General software / engineering / product builds (distinctive icons, NOT blanket laptops!)
  if (/\b(software|app\b|webapp|api|backend|frontend|sdk|library|plugin|compiler|agent|cli|tool|platform|code|coding|dev|system)\b/.test(haystack)) {
    return {
      emojis: ["⚙️", "🧩", "🛠️", "🚀", "⚡", "🧭", "🔧", "✨"],
      outlines: ["terminal", "layers", "compass", "target", "sparkles"],
    };
  }

  // General recurring practice or personal growth
  if (activity.recurrencePreference || activity.nature === "ongoing_activity" || activity.nature === "interest") {
    return {
      emojis: ["🌱", "🌿", "✨", "🧭", "☀️", "🎯", "🪶", "🕯️"],
      outlines: ["leaf", "sun", "compass", "sparkles", "heart"],
    };
  }

  // Default open-ended workspace
  return {
    emojis: ["🧭", "✨", "🌱", "🎯", "📌", "🪶", "🌿", "💡"],
    outlines: ["layers", "compass", "sparkles", "target", "leaf"],
  };
}

/**
 * Resolves the active icon and picker suggestions for a workspace.
 * - Never overwrites manual `custom` or `none` overrides.
 * - Prefers distinct relevant emojis across sibling workspaces when `usedEmojis` is provided.
 * - Preserves full Unicode emoji sequences and supports outline-icon preference.
 */
export function resolveWorkspaceIdentity(
  activity: WorkspaceIdentityInput,
  usedEmojis?: ReadonlySet<string>,
): ResolvedWorkspaceIdentity {
  const fallback = inferContextualProfile(activity);
  const ai = activity.visualIdentity ? sanitizeVisualIdentity(activity.visualIdentity) : null;

  // Merge AI suggestions first (when grounded), padded with contextual fallback to 6-12 distinct emojis
  const suggestedEmojis: string[] = [];
  const seenEmoji = new Set<string>();
  const addEmoji = (e: string | null | undefined) => {
    const clean = sanitizeSingleEmoji(e);
    if (!clean || seenEmoji.has(clean)) return;
    seenEmoji.add(clean);
    suggestedEmojis.push(clean);
  };
  if (ai?.recommendedEmoji) addEmoji(ai.recommendedEmoji);
  for (const e of ai?.suggestedEmojis || []) addEmoji(e);
  for (const e of fallback.emojis) {
    if (suggestedEmojis.length >= 10) break;
    addEmoji(e);
  }

  const suggestedOutlines: OutlineIconId[] = [];
  const seenOutline = new Set<OutlineIconId>();
  const addOutline = (id: OutlineIconId | null | undefined) => {
    if (!id || seenOutline.has(id)) return;
    seenOutline.add(id);
    suggestedOutlines.push(id);
  };
  if (ai?.outlineIcon) addOutline(ai.outlineIcon);
  for (const id of fallback.outlines) {
    if (suggestedOutlines.length >= 6) break;
    addOutline(id);
  }
  if (suggestedOutlines.length === 0) suggestedOutlines.push("layers");

  const preferOutline = ai ? ai.preferOutline : Boolean(fallback.preferOutline);
  const defaultOutline = suggestedOutlines[0];

  // Pick a distinct relevant automatic emoji when siblings already claim the primary choice
  let recommendedEmoji: string | null = preferOutline ? null : (suggestedEmojis[0] || null);
  if (recommendedEmoji && usedEmojis && usedEmojis.has(recommendedEmoji)) {
    const distinctCandidate = suggestedEmojis.slice(1, 5).find((e) => !usedEmojis.has(e));
    if (distinctCandidate) recommendedEmoji = distinctCandidate;
  }

  // Determine effective mode while staying backward-compatible with legacy `icon` strings
  const customEmoji = sanitizeSingleEmoji(activity.icon);
  const customOutline = sanitizeOutlineIcon(activity.outlineIcon);
  const explicitMode = sanitizeIconMode(activity.iconMode);
  const mode: WorkspaceIconMode =
    explicitMode || (customEmoji || customOutline ? "custom" : "auto");

  if (mode === "none") {
    return {
      mode: "none",
      activeKind: "none",
      emoji: null,
      outlineIcon: defaultOutline,
      recommendedEmoji,
      suggestedEmojis,
      suggestedOutlines,
      preferOutline,
    };
  }

  if (mode === "custom") {
    if (customEmoji) {
      return {
        mode: "custom",
        activeKind: "emoji",
        emoji: customEmoji,
        outlineIcon: customOutline || defaultOutline,
        recommendedEmoji,
        suggestedEmojis,
        suggestedOutlines,
        preferOutline,
      };
    }
    if (customOutline) {
      return {
        mode: "custom",
        activeKind: "outline",
        emoji: null,
        outlineIcon: customOutline,
        recommendedEmoji,
        suggestedEmojis,
        suggestedOutlines,
        preferOutline,
      };
    }
  }

  // Automatic selection
  if (preferOutline || !recommendedEmoji) {
    return {
      mode: "auto",
      activeKind: "outline",
      emoji: null,
      outlineIcon: defaultOutline,
      recommendedEmoji,
      suggestedEmojis,
      suggestedOutlines,
      preferOutline,
    };
  }

  return {
    mode: "auto",
    activeKind: "emoji",
    emoji: recommendedEmoji,
    outlineIcon: defaultOutline,
    recommendedEmoji,
    suggestedEmojis,
    suggestedOutlines,
    preferOutline,
  };
}

/**
 * Resolves identities for an ordered list of workspaces in a single deterministic pass
 * so Sidebar, My World, Home, and Workspace headers show consistent, distinct icons.
 */
export function resolveWorkspaceIdentityMap<T extends WorkspaceIdentityInput & { id: string }>(
  activities: readonly T[],
): Map<string, ResolvedWorkspaceIdentity> {
  const map = new Map<string, ResolvedWorkspaceIdentity>();
  const used = new Set<string>();

  // First reserve all explicitly customized emojis so auto workspaces avoid colliding with them
  for (const activity of activities) {
    const mode = sanitizeIconMode(activity.iconMode);
    const custom = sanitizeSingleEmoji(activity.icon);
    if (mode !== "none" && mode !== "auto" && custom) {
      used.add(custom);
    }
  }

  // Resolve in stable order (pinned first, then alphabetical id for determinism across views)
  const ordered = [...activities].sort((a, b) => a.id.localeCompare(b.id));
  for (const activity of ordered) {
    const resolved = resolveWorkspaceIdentity(activity, used);
    map.set(activity.id, resolved);
    if (resolved.activeKind === "emoji" && resolved.emoji) {
      used.add(resolved.emoji);
    }
  }
  return map;
}

/**
 * Naturally capitalizes purely lowercase workspace names ("yoga" -> "Yoga")
 * while preserving intentional mixed-case names ("GestureOS", "NEST 3.0", "iOS").
 */
export function formatWorkspaceDisplayTitle(name: string): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "";
  if (/[A-Z]/.test(trimmed)) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
