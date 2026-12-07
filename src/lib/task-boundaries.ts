// A second finite action after a conjunction/list separator is a boundary worth
// auditing. Object lists ("buy bread and milk") and connected scenes stay intact.
const verbs = /\b(?:buy|call|email|send|submit|finish|complete|clean|wash|pay|book|schedule|write|read|study|review|approve|build|create|fix|update|prepare|make|do|file|renew|return|collect|pick\s+up|drop\s+off|visit|contact|reply|print|upload|download|order|cancel|check|take|practice|practise|repair|deliver|design|implement|test|learn|organize|organise)\b/i;
const connector = /(?:\b(?:and\s+(?:also\s+)?|also\s+|then\s+|aur\s+|phir\s+)|&\s*|[;.!?\n]+\s*(?:[-*•]|\d+[.)])?\s*|,\s*|\s+\d+[.)]\s+)/gi;
const actionStart = /^(?:(?:i|we)\s+)?(?:(?:also|need\s+to|have\s+to|want\s+to|will|must|should|please|remind\s+me\s+to)\s+)*(?:buy|call|email|send|submit|finish|complete|clean|wash|pay|book|schedule|write|read|study|review|approve|build|create|fix|update|prepare|make|do|file|renew|return|collect|pick\s+up|drop\s+off|visit|contact|reply|print|upload|download|order|cancel|check|take|practice|practise|repair|deliver|design|implement|test|learn|organize|organise)\b/i;
const hindiAction = /\b(?:karna|karni|karne|banana|banani|bhejna|bhejni|padhna|likhna|dena|lena|kharidna|karunga|karungi)\b/i;

export function hasIndependentActions(text: string): boolean {
  for (const match of text.matchAll(connector)) {
    const before = text.slice(0, match.index);
    const after = text.slice(match.index! + match[0].length).trimStart();
    const first = before.match(verbs);
    const hasObject = first && /[\p{L}\p{N}]/u.test(before.slice(first.index! + first[0].length));
    if ((hasObject || hindiAction.test(before)) &&
      (actionStart.test(after) || (/^(?:aur|phir)/i.test(match[0]) && hindiAction.test(after)))) return true;
  }
  return false;
}

export function hasCombinedTask(
  items: Array<{ content: string; calendar_action: { task?: { title: string; subtasks?: Array<{ title: string }> } | null } }>
): boolean {
  return items.some(item => {
    const task = item.calendar_action.task;
    if (!task) return false;
    if (task.subtasks && task.subtasks.length > 0) {
      return hasIndependentActions(task.title);
    }
    return hasIndependentActions(item.content);
  });
}
