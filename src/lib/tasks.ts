import { canonicalCategory, isObligation, type LedgerItem } from './ledger';
import { intentionState, localDay, type IntentionState } from './intention-state';
import { taskMetadata, type TaskKind, type TaskPriority, type TaskSubtask } from './task-state';
import { zonedDateTimeToUtc } from './time';
import { memorySource } from './memory-source';

export type JournalTask = {
  id: string; title: string; content: string; due_at: string | null; kind: TaskKind;
  priority?: TaskPriority;
  completed: boolean; completed_at: string | null; updated_at: string;
  created_at: string; tags: string[]; subtasks: TaskSubtask[];
};
export class TaskConflictError extends Error {}

export type QuestionableTaskCandidate = {
  id: string;
  title: string;
  reason: string;
  created_at: string;
};

/**
 * Evaluates whether an auto-extracted item is actually an ongoing activity,
 * continuous interest, wish, or background bio rather than a finite task (Part 17).
 * Preserves explicit finite responsibilities, deadlines, reminders, and user-edited tasks.
 */
export function assessQuestionableTask(
  item: LedgerItem,
  due: string | null,
): { questionable: boolean; reason: string } {
  if (due) return { questionable: false, reason: '' };
  const text = (item.content || '').trim();
  if (!text) return { questionable: false, reason: '' };
  // Flexible ongoing habits/routines are NEVER finite one-off checkboxes (even if phrased as "build a daily habit").
  if (
    !/\b(remind me|reminder|before friday|before monday|tomorrow|by tonight|deadline|submit|pay |call |email )\b/i.test(text) &&
    /\b(build\s+(a\s+)?(daily|weekly|regular|consistent|new)?\s*[a-z\s]{0,24}\s*habit|form\s+a\s+habit|aadat\s+banan[ai]|daily\s+karne\s+ki\s+koshish|try\s+to\s+(do|practice)\s+[a-z\s]{1,24}\s+(daily|every\s+day|regularly)|kabhi\s+skip\s+ho\s+gaya|even\s+if\s+(occasionally\s+)?skipped|make\s+(it|this)\s+a\s+(daily|regular)\s+habit)\b/i.test(
      text,
    )
  ) {
    return { questionable: true, reason: 'Ongoing personal habit or flexible routine, not a finite one-off task.' };
  }
  // Never flag explicit finite actions, deliverables, deadlines, or reminders
  if (
    /\b(submit|finish|complete|fix|send|call|email|pay|buy|book|apply to|build a |create a |make a |write a |deploy|ship|test|verify|ask|search for|remind me|prepare|update|before friday|before monday|tomorrow|by tonight)\b/i.test(
      text,
    )
  ) {
    return { questionable: false, reason: '' };
  }
  if (/\b((i )?(monitor|track|watch|follow|check)\s+(my\s+)?(portfolio|markets?|stocks?|investments?)\s*(regularly|daily|often)?|i do swing trading)\b/i.test(text)) {
    return { questionable: true, reason: 'Continuous interest or habit, not a finite one-off task.' };
  }
  if (/\b(i (enjoy|love|like) (researching|exploring|reading|watching|learning)|interested in (learning|researching|exploring))\b/i.test(text)) {
    return { questionable: true, reason: 'Personal interest rather than a finite commitment.' };
  }
  if (/\b((i )?(might|maybe|someday|one day|want to|would like to)\s+(learn|try|explore|read|visit|check out))\b/i.test(text)) {
    return { questionable: true, reason: 'Exploratory wish rather than a scheduled commitment.' };
  }
  if (
    /\b((i am |i'm )?(currently )?(developing|building|working as|participating in|searching for|in my final year|studying|a developer|an intern)|ongoing project)\b/i.test(
      text,
    )
  ) {
    return { questionable: true, reason: 'Ongoing activity or background context, not a finite task.' };
  }
  return { questionable: false, reason: '' };
}

function isOngoingAmbitionOrBio(item: LedgerItem, due: string | null): boolean {
  return assessQuestionableTask(item, due).questionable;
}

/**
 * Produces a reversible cleanup preview for previously stored questionable auto-tasks (Part 17).
 * Never silently deletes anything.
 */
export function questionableStoredTasks(items: LedgerItem[], timezone = 'UTC'): QuestionableTaskCandidate[] {
  const results: QuestionableTaskCandidate[] = [];
  for (const item of items) {
    if (item.calendar_action?.task_intent === false) continue;
    const plan = intentionState(item);
    if (plan?.status === 'completed' || plan?.status === 'released' || plan?.status === 'paused') continue;
    const metadata = taskMetadata(item.calendar_action?.task);
    const category = canonicalCategory(item.category);
    const scheduledWork = isObligation(item.category, item.calendar_action) && ['task', 'reminder'].includes(item.calendar_action?.kind || '');
    if (!metadata && category !== 'Task' && category !== 'Reminder' && !scheduledWork) continue;
    if (category === 'Reminder' || item.calendar_action?.kind === 'reminder') continue;
    const due = metadata ? metadata.due_at : plan?.target_date
      ? zonedDateTimeToUtc(`${plan.target_date}T09:00`, timezone)
      : item.calendar_action?.is_actionable ? item.calendar_action.start_time || null : null;
    const title = plan?.title || metadata?.title || item.memory?.title || memorySource(item.calendar_action?.memory)?.title || item.content.slice(0, 140);
    const checkContent = assessQuestionableTask(item, due);
    const checkTitle = assessQuestionableTask({ ...item, content: title }, due);
    const hit = checkContent.questionable ? checkContent : checkTitle.questionable ? checkTitle : null;
    if (hit) {
      results.push({ id: item.id, title, reason: hit.reason, created_at: item.created_at });
    }
  }
  return results;
}

export function toTask(item: LedgerItem, timezone = 'UTC'): JournalTask | null {
  if (item.calendar_action?.task_intent === false) return null;
  const metadata = taskMetadata(item.calendar_action?.task);
  const category = canonicalCategory(item.category);
  const plan = intentionState(item);
  const scheduledWork = isObligation(item.category, item.calendar_action) && ['task', 'reminder'].includes(item.calendar_action?.kind || '');
  if (category === 'Event' || (isObligation(item.category, item.calendar_action) && item.calendar_action?.kind === 'event')) return null;
  if (!metadata && category !== 'Task' && category !== 'Reminder' && !scheduledWork) return null;
  if (plan?.status === 'released' || plan?.status === 'paused') return null;
  const due = metadata ? metadata.due_at : plan?.target_date
    ? zonedDateTimeToUtc(`${plan.target_date}T09:00`, timezone)
    : item.calendar_action?.is_actionable ? item.calendar_action.start_time || null : null;
  const title = plan?.title || metadata?.title || item.memory?.title || memorySource(item.calendar_action?.memory)?.title || item.content.slice(0, 140);
  if (
    !plan &&
    (isOngoingAmbitionOrBio(item, due) ||
      isOngoingAmbitionOrBio({ ...item, content: title }, due))
  ) {
    return null;
  }
  const deadline = taskMetadata({ version: 1, title, due_at: due })?.due_at || null;
  const kind = metadata?.kind ?? (category === 'Reminder' || item.calendar_action?.kind === 'reminder' ? 'reminder' : 'task');
  const priority: TaskPriority =
    metadata?.priority ??
    (/\b(high\s+priority|top\s+priority|priority\s*!|urgent|asap|bahut\s+important|bohot\s+important|very\s+important|zaroori|critical)\b/i.test(
      `${title} ${item.content}`,
    )
      ? 'high'
      : 'normal');
  return { id: item.id, title, kind, priority,
    content: item.content, due_at: deadline, completed: plan?.status === 'completed',
    completed_at: plan?.status === 'completed' ? plan.updated_at : null,
    updated_at: plan?.updated_at || item.created_at, created_at: item.created_at, tags: item.tags || [],
    subtasks: metadata?.subtasks ?? [] };
}

export function taskList(items: LedgerItem[], timezone = 'UTC'): JournalTask[] {
  return items.map(item => toTask(item, timezone)).filter((task): task is JournalTask => task !== null)
    .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.due_at || '9999').localeCompare(b.due_at || '9999') || b.created_at.localeCompare(a.created_at));
}

export function taskUpdate(item: LedgerItem, patch: Record<string, unknown>, timezone: string, now = new Date()) {
  if (item.calendar_action?.task_intent === false) throw new Error('This entry is not an active task.');
  const prior = intentionState(item);
  // Reversible release / restore for questionable task cleanup (Part 17)
  if (patch.status === 'released' || patch.status === 'active') {
    const metadata = taskMetadata(item.calendar_action?.task);
    const title = prior?.title || metadata?.title || item.memory?.title || item.content.slice(0, 140);
    const state: IntentionState = {
      version: 1,
      status: patch.status,
      title,
      next_step: prior?.next_step || '',
      target_date: prior?.target_date ?? null,
      target_amount: prior?.target_amount ?? null,
      saved_amount: prior?.saved_amount ?? null,
      currency: prior?.currency || (/Kolkata|Calcutta/.test(timezone) ? 'INR' : 'USD'),
      updated_at: now.toISOString(),
    };
    const calendar = item.calendar_action || { is_actionable: false };
    return { ...calendar, task_intent: true, review_state: state };
  }
  const current = toTask(item, timezone);
  if (!current) throw new Error('This entry is not an active task.');
  if (patch.expected_updated_at !== undefined && patch.expected_updated_at !== current.updated_at) throw new TaskConflictError('This task changed elsewhere. Refresh before saving your edits.');
  if (patch.completed !== undefined && typeof patch.completed !== 'boolean') throw new Error('Choose whether the task is complete.');
  const subtasksInputRaw = patch.subtasks === undefined ? (current.subtasks.length ? current.subtasks : undefined) : patch.subtasks;
  // Preserve each subtask's own completed_at timestamp instead of overwriting all historical subtasks with the parent's latest updated_at.
  const prevById = new Map(current.subtasks.map(s => [s.id, s]));
  const subtasksInput = Array.isArray(subtasksInputRaw)
    ? subtasksInputRaw.map((raw) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
        const r = raw as Record<string, unknown>;
        const id = typeof r.id === 'string' ? r.id : '';
        const prev = id ? prevById.get(id) : undefined;
        const nextDone = Boolean(r.completed);
        if (nextDone) {
          const existingTs = typeof r.completed_at === 'string' ? r.completed_at : prev?.completed_at;
          return { ...r, completed_at: prev?.completed ? (existingTs || current.updated_at) : (existingTs || now.toISOString()) };
        }
        return { ...r, completed_at: null };
      })
    : subtasksInputRaw;
  const metadata = taskMetadata({ version: 1, kind: current.kind, priority: patch.priority === undefined ? current.priority : patch.priority, title: patch.title === undefined ? current.title : patch.title,
    due_at: patch.due_at === undefined ? current.due_at : patch.due_at, subtasks: subtasksInput });
  if (!metadata) throw new Error('Use a title of up to 140 characters, valid subtasks, and a valid deadline (or leave the deadline empty).');
  const completed = patch.completed === undefined ? current.completed : patch.completed as boolean;
  const subtasksChanged = JSON.stringify(current.subtasks) !== JSON.stringify(metadata.subtasks ?? []);
  const state: IntentionState = { version: 1, status: completed ? 'completed' : 'active', title: metadata.title,
    next_step: prior?.next_step || '', target_date: metadata.due_at ? localDay(new Date(metadata.due_at), timezone) : null,
    target_amount: prior?.target_amount ?? null, saved_amount: prior?.saved_amount ?? null, currency: prior?.currency || (/Kolkata|Calcutta/.test(timezone) ? 'INR' : 'USD'),
    updated_at: !subtasksChanged && completed === current.completed && metadata.title === current.title && metadata.due_at === current.due_at ? current.updated_at : now.toISOString() };
  const calendar = item.calendar_action || { is_actionable: false };
  return { ...calendar, task_intent: true, task: metadata, review_state: state };
}

/** Only stored, validated items can appear in a note's save receipt. */
export function detectedEvents(items: LedgerItem[]) {
  return items.flatMap(item => {
    const calendar = item.calendar_action;
    if (calendar?.kind !== 'event' || !calendar.is_actionable || !calendar.start_time ||
      !isObligation(item.category, calendar)) return [];
    return [{ id: item.id, title: calendar.title || item.content, starts_at: calendar.start_time,
      calendar_synced: item.calendar_status === 'synced' }];
  });
}
