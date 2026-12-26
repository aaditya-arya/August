'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { generateGoogleCalendarUrl } from '@/lib/calendar';
import { useJournalDraft } from '@/components/CloudDraftProvider';
import { flyPassage } from '@/lib/journal-motion';
import { refreshTasks, updateTask, useTasks } from '@/lib/use-tasks';
import type { JournalTask, QuestionableTaskCandidate } from '@/lib/tasks';
import { useReviewClock } from '@/lib/use-intentions';

function deadline(task: JournalTask) {
  if (!task.due_at) return 'No deadline';
  return new Date(task.due_at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function TasksPage() {
  const { tasks, loading, error, updating } = useTasks();
  const { view: draftView } = useJournalDraft();
  const organizingDraft = draftView.busy === 'organize' || draftView.cloud?.status === 'organizing';
  const unfinishedDraft = !organizingDraft && draftView.cloud?.status === 'editing' && Boolean(draftView.content.trim());
  const now = useReviewClock();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [filter, setFilter] = useState<'open' | 'completed' | 'all'>('open');
  const [editing, setEditing] = useState<JournalTask | null>(null);
  const [notice, setNotice] = useState<JournalTask | null>(null);
  const [openNoteIds, setOpenNoteIds] = useState<Record<string, boolean>>({});

  // Part 17: Reversible cleanup preview for previously auto-generated questionable tasks
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [questionable, setQuestionable] = useState<QuestionableTaskCandidate[]>([]);
  const [releasedHistory, setReleasedHistory] = useState<Array<{ id: string; title: string }>>([]);

  const completed = tasks.filter((task) => task.completed).length;
  const visible = tasks
    .filter((task) => filter === 'all' || task.completed === (filter === 'completed'))
    .sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        (a.due_at || '9999').localeCompare(b.due_at || '9999'),
    );

  async function toggle(task: JournalTask, from: DOMRect) {
    try {
      await updateTask(task.id, { completed: !task.completed });
      setNotice(task.completed ? null : task);
      if (!task.completed) {
        flyPassage(from, 'nav a[href="/clusters"]', task.title, '#d8d1fc', 0, { kind: 'memory' });
      }
    } catch {
      /* The shared task board shows the error and restores the card. */
    }
  }

  async function openCleanupPreview() {
    if (cleanupOpen) {
      setCleanupOpen(false);
      return;
    }
    setCleanupOpen(true);
    setCleanupLoading(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const res = await fetch(`/api/tasks?cleanup=preview&timezone=${encodeURIComponent(tz)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setQuestionable(Array.isArray(json.questionable) ? json.questionable : []);
      }
    } finally {
      setCleanupLoading(false);
    }
  }

  async function releaseQuestionable(item: QuestionableTaskCandidate) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const res = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: item.id, status: 'released', timezone: tz }),
    });
    if (res.ok) {
      setQuestionable((prev) => prev.filter((q) => q.id !== item.id));
      setReleasedHistory((prev) => [{ id: item.id, title: item.title }, ...prev.slice(0, 4)]);
      await refreshTasks();
    }
  }

  async function restoreReleased(entry: { id: string; title: string }) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const res = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: entry.id, status: 'active', timezone: tz }),
    });
    if (res.ok) {
      setReleasedHistory((prev) => prev.filter((r) => r.id !== entry.id));
      await refreshTasks();
    }
  }

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8 pb-28 md:px-10 md:py-10">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Tasks &amp; reminders
          </p>
          <h1 className="font-serif text-3xl md:text-4xl tracking-tight">Finite responsibilities</h1>
          <p className="mt-2 max-w-2xl text-sm md:text-base text-muted">
            Explicit commitments, deadlines, and reminders — ongoing projects and interests live in My World.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void openCleanupPreview()}
            className="august-pill inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium cursor-pointer"
          >
            <Sparkles size={15} className="text-accent" />
            {cleanupOpen ? 'Hide cleanup' : 'Review auto-tasks'}
          </button>
          <Link
            href="/"
            className="flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-white dark:text-background"
          >
            <Plus size={17} /> Capture task
          </Link>
        </div>
      </div>

      {/* Part 17: Reversible cleanup preview drawer (never silently deletes!) */}
      {cleanupOpen && (
        <section className="mb-7 august-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Questionable auto-generated tasks (reversible)
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Ongoing activities, habits, or wishes that don&apos;t belong as finite checkboxes. Nothing is deleted — you can restore any dismissed item.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCleanupOpen(false)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>
          {cleanupLoading ? (
            <p className="text-sm text-muted flex items-center gap-2">
              <Loader2 size={15} className="animate-spin text-accent" /> Checking tasks…
            </p>
          ) : questionable.length === 0 ? (
            <p className="text-sm text-muted">
              Your task list looks clean — no ongoing activities or wishes are currently mixed in as tasks.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {questionable.map((q) => (
                <li key={q.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{q.title}</p>
                    <p className="text-xs text-muted">{q.reason}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void releaseQuestionable(q)}
                      className="august-pill rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      Dismiss from tasks
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setQuestionable((prev) => prev.filter((item) => item.id !== q.id))
                      }
                      className="rounded-lg px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {releasedHistory.length > 0 && (
            <div className="pt-2 border-t border-border/60 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted">Recently dismissed:</span>
              {releasedHistory.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void restoreReleased(r)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-accent hover:underline cursor-pointer"
                >
                  <Undo2 size={11} /> Restore “{r.title.slice(0, 32)}”
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(['open', 'completed', 'all'] as const).map((value) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`rounded-full px-4 py-2 text-sm font-medium cursor-pointer ${
                filter === value
                  ? 'bg-accent text-white dark:text-background'
                  : 'border border-border text-muted hover:text-foreground'
              }`}
            >
              {value === 'open'
                ? `To do (${tasks.length - completed})`
                : value === 'completed'
                  ? `Completed (${completed})`
                  : `All (${tasks.length})`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-border p-1">
          {(['grid', 'list'] as const).map((value) => (
            <button
              key={value}
              aria-label={`${value} view`}
              aria-pressed={view === value}
              onClick={() => setView(value)}
              className={`rounded-lg p-2 cursor-pointer ${
                view === value ? 'bg-accent/10 text-accent' : 'text-muted'
              }`}
            >
              {value === 'grid' ? <LayoutGrid size={18} /> : <List size={18} />}
            </button>
          ))}
          <button
            aria-label="Refresh tasks"
            onClick={() => void refreshTasks()}
            disabled={loading || updating.length > 0}
            className="rounded-lg p-2 text-muted cursor-pointer"
          >
            <RotateCcw size={17} />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 text-sm text-rose-700 dark:text-rose-300">
          {error}
          <button onClick={() => void refreshTasks()} className="ml-3 underline cursor-pointer">
            Try again
          </button>
        </div>
      )}
      {organizingDraft && (
        <p role="status" className="mb-6 flex items-center gap-3 rounded-2xl border border-accent/25 bg-accent/5 px-5 py-4 text-sm text-foreground">
          <Loader2 size={16} className="shrink-0 animate-spin text-accent" />
          <span>Organizing your latest journal entry into tasks…</span>
        </p>
      )}
      {unfinishedDraft && (
        <p className="mb-6 rounded-2xl border border-border px-5 py-4 text-sm text-muted">
          Your journal draft is still open.{' '}
          <Link href="/memories" className="text-accent underline">
            Continue writing or organize it
          </Link>{' '}
          to add its tasks here.
        </p>
      )}
      {loading && (
        <p role="status" className="flex items-center gap-3 py-12 text-base text-muted">
          <Loader2 size={18} className="animate-spin text-accent" /> Opening your tasks…
        </p>
      )}
      {!loading && !organizingDraft && !visible.length && (
        <div className="august-card rounded-3xl border-dashed px-7 py-14 text-center">
          <CheckCircle2 className="mx-auto mb-4 text-accent" size={34} />
          <h2 className="font-serif text-2xl">
            {filter === 'completed'
              ? 'Completed responsibilities will appear here.'
              : tasks.length
                ? 'Nothing open in this filter.'
                : 'No finite tasks right now.'}
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
            {tasks.length
              ? 'Switch filters above to see completed items.'
              : 'Write a concrete commitment like “Need to test Firefox tomorrow” or “Remind me to apply before Friday” to capture one.'}
          </p>
        </div>
      )}

      {/* Clean, focused task cards — never dump long journal prose on every card */}
      <div
        className={
          view === 'grid'
            ? 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'
            : 'grid grid-cols-1 gap-3'
        }
      >
        {visible.map((task) => {
          const hasExtraNote =
            Boolean(task.content?.trim()) &&
            task.content.trim().toLowerCase() !== task.title.trim().toLowerCase();
          const noteOpen = Boolean(openNoteIds[task.id]);
          const overdue = !task.completed && Boolean(task.due_at) && Date.parse(task.due_at!) < now;
          return (
            <article
              key={task.id}
              className={`august-card rounded-2xl p-5 flex flex-col gap-3 transition-all ${
                task.completed ? 'opacity-65' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  disabled={updating.includes(task.id)}
                  onClick={(event) =>
                    void toggle(
                      task,
                      event.currentTarget.closest('article')?.getBoundingClientRect() ??
                        event.currentTarget.getBoundingClientRect(),
                    )
                  }
                  aria-label={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`}
                  className={`mt-0.5 shrink-0 rounded-full p-0.5 cursor-pointer ${
                    task.completed ? 'bg-accent text-white dark:text-background' : 'text-accent hover:bg-accent/10'
                  }`}
                >
                  {updating.includes(task.id) ? (
                    <Loader2 size={20} className="animate-spin" />
                  ) : task.completed ? (
                    <Check size={20} />
                  ) : (
                    <Circle size={20} />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <h2
                    className={`break-words text-base font-semibold leading-snug text-foreground ${
                      task.completed ? 'line-through decoration-accent/50' : ''
                    }`}
                  >
                    {task.title}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    {task.kind === 'reminder' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-medium text-accent">
                        <Bell size={11} /> Reminder
                      </span>
                    )}
                    {task.due_at && (
                      <span
                        className={`inline-flex items-center gap-1 ${
                          overdue ? 'text-rose-600 dark:text-rose-400 font-medium' : 'text-muted'
                        }`}
                      >
                        <Clock3 size={12} /> {deadline(task)}
                      </span>
                    )}
                    {task.tags.slice(0, 2).map((tag) => (
                      <Link
                        key={tag}
                        href={`/memories?tab=search`}
                        className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-muted hover:text-accent"
                      >
                        {tag}
                      </Link>
                    ))}
                  </div>
                </div>
                <button
                  disabled={updating.includes(task.id)}
                  onClick={() => setEditing(task)}
                  aria-label={`Edit ${task.title}`}
                  className="rounded-lg p-1.5 text-muted hover:bg-accent/10 hover:text-accent cursor-pointer shrink-0"
                >
                  <Pencil size={15} />
                </button>
              </div>

              {task.subtasks.length > 0 && (
                <ul className="space-y-2 border-t border-border/60 pt-3 pl-8">
                  {task.subtasks.map((step) => (
                    <li key={step.id}>
                      <button
                        type="button"
                        disabled={updating.includes(task.id)}
                        onClick={() => {
                          const nextSubtasks = task.subtasks.map((item) =>
                            item.id === step.id ? { ...item, completed: !item.completed } : item,
                          );
                          void updateTask(task.id, { subtasks: nextSubtasks });
                        }}
                        className="flex w-full items-start gap-2 text-left text-xs leading-5 text-foreground/90 cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                            step.completed ? 'border-accent bg-accent text-white' : 'border-border'
                          }`}
                        >
                          {step.completed && <Check size={9} />}
                        </span>
                        <span className={step.completed ? 'line-through text-muted' : ''}>
                          {step.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {(hasExtraNote || (!task.completed && task.due_at)) && (
                <div className="mt-auto pt-1 pl-8 flex flex-wrap items-center gap-3 text-xs">
                  {hasExtraNote && (
                    <button
                      type="button"
                      onClick={() =>
                        setOpenNoteIds((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                      }
                      className="text-muted hover:text-accent cursor-pointer"
                    >
                      {noteOpen ? 'Hide note' : 'Show note'}
                    </button>
                  )}
                  {!task.completed && task.due_at && (
                    <a
                      href={generateGoogleCalendarUrl(
                        { is_actionable: true, title: task.title, start_time: task.due_at },
                        task.content,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                    >
                      <CalendarPlus size={13} /> Calendar
                    </a>
                  )}
                </div>
              )}

              {noteOpen && hasExtraNote && (
                <p className="pl-8 text-xs leading-relaxed text-muted border-t border-border/50 pt-2">
                  {task.content}
                </p>
              )}
            </article>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-40 flex w-max max-w-[90vw] -translate-x-1/2 items-center gap-4 rounded-2xl border border-border bg-surface px-5 py-3.5 shadow-lg"
        >
          <CheckCircle2 className="shrink-0 text-accent" size={18} />
          <p className="truncate text-sm">Completed “{notice.title}”.</p>
          <button
            onClick={() => {
              void updateTask(notice.id, { completed: false })
                .then(() => setNotice(null))
                .catch(() => {});
            }}
            className="text-sm font-semibold text-accent cursor-pointer"
          >
            Undo
          </button>
          <button aria-label="Dismiss" onClick={() => setNotice(null)} className="cursor-pointer">
            <X size={15} />
          </button>
        </div>
      )}
      {editing && <TaskEditor task={editing} close={() => setEditing(null)} />}
    </div>
  );
}

function TaskEditor({ task, close }: { task: JournalTask; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(task.title);
  const [due, setDue] = useState(() =>
    task.due_at
      ? new Date(Date.parse(task.due_at) - new Date(task.due_at).getTimezoneOffset() * 60_000)
          .toISOString()
          .slice(0, 16)
      : '',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="fixed inset-0 m-auto w-[min(92vw,480px)] rounded-3xl border border-border bg-surface p-7 text-foreground shadow-xl backdrop:bg-black/40"
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError(null);
          try {
            const when = due ? new Date(due) : null;
            if (
              when &&
              new Date(when.getTime() - when.getTimezoneOffset() * 60_000)
                .toISOString()
                .slice(0, 16) !== due
            ) {
              throw new Error('This local time does not exist. Choose another time.');
            }
            await updateTask(task.id, {
              title,
              due_at: when?.toISOString() || null,
              expected_updated_at: task.updated_at,
            });
            close();
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Could not save.');
          } finally {
            setSaving(false);
          }
        }}
        className="space-y-5"
      >
        <h2 className="font-serif text-2xl">Edit task</h2>
        <label className="block text-sm">
          Title
          <input
            autoFocus
            required
            maxLength={140}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-2 block w-full rounded-xl border border-border bg-background px-4 py-3"
          />
        </label>
        <label className="block text-sm">
          Deadline · optional
          <input
            type="datetime-local"
            value={due}
            onChange={(event) => setDue(event.target.value)}
            className="mt-2 block w-full rounded-xl border border-border bg-background px-4 py-3"
          />
        </label>
        <button type="button" onClick={() => setDue('')} className="text-sm text-accent cursor-pointer">
          Keep without a deadline
        </button>
        {error && (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={close}
            className="rounded-xl border border-border px-4 py-2.5 text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            disabled={saving || !title.trim()}
            className="rounded-xl bg-accent px-5 py-2.5 text-sm text-white dark:text-background cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save task'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
