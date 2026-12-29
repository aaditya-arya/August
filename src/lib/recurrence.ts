const NON_RECURRING_FREQ_PATTERN =
  /^(?:once|one[\s-]?time|one[\s-]?off|single|single[\s-]?use|none|never|n\/a|na|ongoing|continuous|indefinite|always|when needed|as needed|someday|eventually|soon|later|pending|adhoc|ad[\s-]?hoc|deadline|fixed|urgent)$/i;

const VALID_RECURRING_FREQ_PATTERN =
  /\b(daily|every\s+(?:day|morning|afternoon|evening|night|week|month|weekday|weekend|other\s+day|\d+\s*(?:days?|weeks?|months?)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|weekly|bi[\s-]?weekly|fortnightly|monthly|twice\s+a|three\s+times|\d+\s*(?:x|times)\s*(?:a|per)\s*(?:day|week|month)|weekdays|weekends|alternate\s+days?|regularly|routinely)\b/i;

/**
 * Strictly validates that a recurrence frequency represents an actual repeated cadence.
 * Rejects one-time tasks ("once", "one-time") and open-ended project states ("ongoing").
 * Zero server/Node dependencies so it is safe in both server and client bundles.
 */
export function isValidRecurringFrequency(freq: unknown): boolean {
  if (typeof freq !== "string") return false;
  const trimmed = freq.trim().replace(/\s+/g, " ");
  if (!trimmed) return false;
  if (NON_RECURRING_FREQ_PATTERN.test(trimmed)) return false;
  return VALID_RECURRING_FREQ_PATTERN.test(trimmed);
}
