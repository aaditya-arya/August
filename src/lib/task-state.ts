export type TaskKind = 'task' | 'reminder';
export type TaskPriority = 'high' | 'normal' | 'low';
export type TaskSubtask = { id: string; title: string; completed: boolean };
export type TaskMetadata = { version: 1; title: string; due_at: string | null; kind?: TaskKind; priority?: TaskPriority; subtasks?: TaskSubtask[] };

function normalizeSubtasks(value: unknown): TaskSubtask[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 12) return null;
  const seen = new Set<string>();
  const items: TaskSubtask[] = [];
  for (let index = 0; index < value.length; index++) {
    const entry = value[index];
    let rawId: string | undefined;
    let rawTitle: unknown;
    let rawCompleted: unknown = false;
    if (typeof entry === 'string') {
      rawTitle = entry;
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const record = entry as Record<string, unknown>;
      if (record.id !== undefined && typeof record.id !== 'string') return null;
      if (record.completed !== undefined && typeof record.completed !== 'boolean') return null;
      rawId = typeof record.id === 'string' && record.id.trim() ? record.id.trim().slice(0, 64) : undefined;
      rawTitle = record.title;
      rawCompleted = record.completed ?? false;
    } else {
      return null;
    }
    if (typeof rawTitle !== 'string') return null;
    const title = rawTitle.trim();
    if (!title || title.length > 160) return null;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ id: rawId || `st-${items.length + 1}`, title, completed: Boolean(rawCompleted) });
  }
  return items.length ? items : undefined;
}

export function taskMetadata(value: unknown): TaskMetadata | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.version !== 1 || typeof raw.title !== 'string' || !raw.title.trim() || raw.title.length > 140) return null;
  if (raw.kind !== undefined && raw.kind !== 'task' && raw.kind !== 'reminder') return null;
  if (raw.priority !== undefined && raw.priority !== 'high' && raw.priority !== 'normal' && raw.priority !== 'low') return null;
  if (raw.due_at !== null) {
    if (typeof raw.due_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(raw.due_at) || !Number.isFinite(Date.parse(raw.due_at))) return null;
    const date = raw.due_at.slice(0, 10);
    if (new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date || Number(raw.due_at.slice(11, 13)) > 23) return null;
  }
  const subtasks = normalizeSubtasks(raw.subtasks);
  if (subtasks === null) return null;
  return { version: 1, title: raw.title.trim(), due_at: raw.due_at === null ? null : new Date(raw.due_at as string).toISOString(),
    ...(raw.kind ? { kind: raw.kind } : {}),
    ...(raw.priority ? { priority: raw.priority } : {}),
    ...(subtasks ? { subtasks } : {}) };
}
