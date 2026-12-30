const NON_RECURRING_FREQ_PATTERN =
  /^(?:once|one[\s-]?time|one[\s-]?off|single|single[\s-]?use|none|never|n\/a|na|ongoing|continuous|indefinite|always|when needed|as needed|someday|eventually|soon|later|pending|adhoc|ad[\s-]?hoc|deadline|fixed|urgent)$/i;

const VALID_RECURRING_FREQ_PATTERN =
  /\b(daily|roz(?:ana)?|har\s+(?:roz|din|subah|shaam|raat)|din\s+mein\s+(?:\d+|ek|do|teen|char|paanch)\s+baar|(?:\d+|ek|do|teen|char|paanch)\s+baar\s+(?:roz|daily|din\s+mein)|every\s+(?:day|morning|afternoon|evening|night|week|month|weekday|weekend|other\s+day|\d+\s*(?:days?|weeks?|months?)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|weekly|bi[\s-]?weekly|fortnightly|monthly|once\s+a\s+(?:day|week|month)|twice\s+(?:a\s+(?:day|week|month)|daily|weekly)|thrice\s+(?:a\s+(?:day|week|month)|daily|weekly)|three\s+times\s*(?:a\s+(?:day|week|month)|daily|weekly)?|\d+\s*(?:x|times)\s*(?:(?:a|per)\s*(?:day|week|month)|daily|weekly|monthly)|weekdays|weekends|alternate\s+days?|regularly|routinely)\b/i;

const WORD_NUMBERS: Record<string, number> = {
  once: 1,
  one: 1,
  ek: 1,
  twice: 2,
  two: 2,
  do: 2,
  thrice: 3,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  six: 6,
  chhe: 6,
};

/**
 * Strictly validates that a recurrence frequency represents an actual repeated cadence
 * in English or Hinglish. Rejects one-time tasks ("once", "one-time") and open-ended states ("ongoing").
 * Zero server/Node dependencies so it is safe in both server and client bundles.
 */
export function isValidRecurringFrequency(freq: unknown): boolean {
  if (typeof freq !== "string") return false;
  const trimmed = freq.trim().replace(/\s+/g, " ");
  if (!trimmed) return false;
  if (NON_RECURRING_FREQ_PATTERN.test(trimmed)) return false;
  return VALID_RECURRING_FREQ_PATTERN.test(trimmed);
}

/**
 * Extracts an explicit daily repetition target (e.g. 3 from "3 times a day",
 * "3 times daily", "din mein 3 baar", "roz 3 baar", "twice daily").
 * Returns null if no explicit daily count was stated — NEVER invents a count from an activity name!
 */
export function parseTimesPerDay(freq: unknown, fallbackText = ""): number | null {
  const candidates = [typeof freq === "string" ? freq : "", fallbackText].filter(Boolean);
  for (const raw of candidates) {
    const s = raw.toLowerCase().replace(/\s+/g, " ").trim();
    if (!s) continue;

    // English: "3 times a day", "3 times daily", "3x a day", "3x daily"
    let m = /\b(\d+)\s*(?:x|times)\s*(?:(?:a|per)\s*day|daily)\b/.exec(s);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 12) return n;
    }

    // Hinglish: "din mein 3 baar", "din me teen baar", "roz 3 baar", "3 baar din mein", "3 baar roz"
    m = /\b(?:din\s+me(?:in)?|roz(?:ana)?|har\s+din)\s+(\d+|ek|do|teen|char|paanch|chhe)\s+baar\b/.exec(s);
    if (m) {
      const n = WORD_NUMBERS[m[1]] ?? Number(m[1]);
      if (n >= 1 && n <= 12) return n;
    }
    m = /\b(\d+|ek|do|teen|char|paanch|chhe)\s+baar\s+(?:din\s+me(?:in)?|roz(?:ana)?|daily|har\s+din)\b/.exec(s);
    if (m) {
      const n = WORD_NUMBERS[m[1]] ?? Number(m[1]);
      if (n >= 1 && n <= 12) return n;
    }

    // English word counts: "twice daily", "twice a day", "thrice daily", "three times a day", "three times daily"
    m = /\b(once|twice|thrice|one|two|three|four|five|six)\s+(?:times\s+)?(?:(?:a|per)\s*day|daily)\b/.exec(s);
    if (m) {
      const n = WORD_NUMBERS[m[1]];
      if (n && n >= 1 && n <= 12) return n;
    }
    if (/\bthrice\b/.test(s) && /\b(day|daily|roz|din)\b/.test(s)) return 3;
    if (/\btwice\b/.test(s) && /\b(day|daily|roz|din)\b/.test(s)) return 2;
  }
  return null;
}

/**
 * Formats a recurring frequency cleanly for UI display.
 */
export function formatFrequencyLabel(freq: string, timesPerDay?: number | null): string {
  const n = timesPerDay ?? parseTimesPerDay(freq);
  if (n && n >= 2) return `${n} times a day`;
  const trimmed = (freq || "").trim();
  if (!trimmed) return "";
  if (/^(roz|rozana|har\s+roz|har\s+din|daily|every\s+day)$/i.test(trimmed)) return "Daily";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Extracts explicit local clock times (HH:mm 24-hour sorted unique) from a user note
 * such as "Roz 9 am, 2 pm aur 7 pm yaad dilana" or "remind me at 09:30 and 19:00".
 * Returns empty array if no explicit clock times appear — NEVER invents times.
 */
export function parseExplicitClockTimes(text: string): string[] {
  if (!text || typeof text !== "string") return [];
  const found = new Set<string>();
  // Match "9 am", "9:30 am", "2pm", "7 pm", "14:00", "09:15"
  const re = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\b/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const rawHour = Number(match[1]);
    const rawMin = match[2] !== undefined ? Number(match[2]) : 0;
    const meridiem = (match[3] || "").replace(/\./g, "").toLowerCase();
    // Require either am/pm OR explicit :mm with valid 24h hour (prevents matching "3 baar" or "3 days"!)
    if (!meridiem && match[2] === undefined) continue;
    if (!Number.isInteger(rawHour) || !Number.isInteger(rawMin) || rawMin < 0 || rawMin > 59) continue;
    let hour = rawHour;
    if (meridiem === "am") {
      if (hour < 1 || hour > 12) continue;
      if (hour === 12) hour = 0;
    } else if (meridiem === "pm") {
      if (hour < 1 || hour > 12) continue;
      if (hour !== 12) hour += 12;
    } else {
      if (hour < 0 || hour > 23) continue;
    }
    found.add(`${String(hour).padStart(2, "0")}:${String(rawMin).padStart(2, "0")}`);
  }
  return [...found].sort();
}

/**
 * Detects explicit reminder cancellation requests ("ab yaad mat dilana", "stop reminding me",
 * "turn off reminders", "don't remind me anymore"). Never triggers on unrelated negations.
 */
export function isExplicitReminderCancellation(text: string): boolean {
  if (!text || typeof text !== "string") return false;
  return /\b(ab\s+yaad\s+mat\s+dila(?:na|o|iye)|yaad\s+mat\s+dila(?:na|o|iye)|reminder(?:s)?\s+(?:band|off|stop|cancel|hata)|stop\s+remind(?:ing|ers?)|don'?t\s+remind\s+me|do\s+not\s+remind\s+me|no\s+more\s+reminders?|cancel\s+(?:the\s+|future\s+)?reminders?|turn\s+off\s+reminders?)\b/i.test(
    text,
  );
}

/**
 * Detects whether a note reports a DAILY TOTAL ("Aaj 2 baar kar liya", "done 2 times today")
 * vs an INCREMENTAL addition ("Ek aur kiya", "did one more", "just did another session").
 */
export function detectDailyCountUpdate(text: string): {
  mode: "daily_total" | "incremental";
  count: number;
} | null {
  if (!text || typeof text !== "string") return null;
  const s = text.toLowerCase().replace(/\s+/g, " ").trim();

  // Incremental phrases first: "ek aur kiya", "1 more done", "did one more", "another session"
  const incMatch =
    /\b(ek|one|1|do|two|2)\s+(?:aur|more)\s+(?:baar\s+)?(?:kiya|kar\s+liya|ho\s+gaya|done|session|completed)?\b/.exec(s) ||
    /\b(?:did|logged|finished|completed)\s+(?:one|1|another)\s+(?:more|session)?\b/.exec(s);
  if (incMatch && /\b(aur|more|another)\b/.test(s)) {
    const rawNum = incMatch[1] || "1";
    const count = WORD_NUMBERS[rawNum] ?? Number(rawNum) ?? 1;
    if (count >= 1 && count <= 12) return { mode: "incremental", count };
  }

  // Daily total phrases: "aaj 2 baar kar liya", "done 2 times today", "did 2 sessions today", "2 of 3 done today"
  const totalMatch =
    /\b(?:aaj|today)\s+(?:total\s+)?(\d+|ek|do|teen|char|paanch)\s+(?:baar|times?|sessions?)\s+(?:kar\s+liya|kiya|ho\s+gaya|done|completed|logged)\b/.exec(s) ||
    /\b(?:done|did|completed|logged|kar\s+liya)\s+(?:total\s+)?(\d+|one|two|three|four|five|ek|do|teen)\s+(?:baar|times?|sessions?)\s+(?:aaj|today|so\s+far)\b/.exec(s) ||
    /\b(\d+|one|two|three|four|five|ek|do|teen)\s+(?:baar|times?|sessions?)\s+(?:kar\s+liya|ho\s+gaya|done|completed)\s+(?:aaj|today|so\s+far)\b/.exec(s);
  if (totalMatch) {
    const count = WORD_NUMBERS[totalMatch[1]] ?? Number(totalMatch[1]);
    if (count >= 1 && count <= 12) return { mode: "daily_total", count };
  }

  return null;
}

/**
 * Detects explicit wish/media completion ("dekh liya", "watched it", "finished watching", "played it")
 * so a resurfaced wishlist item stops resurfacing cleanly.
 */
export function isExplicitWishFulfilled(text: string): boolean {
  if (!text || typeof text !== "string") return false;
  return /\b(dekh\s+liya|dekh\s+li|khel\s+liya|padh\s+liya|sun\s+liya|watched\s+(?:it|this|that|the\s+gameplay)|already\s+watched|finished\s+watching|saw\s+it|done\s+watching)\b/i.test(
    text,
  );
}
