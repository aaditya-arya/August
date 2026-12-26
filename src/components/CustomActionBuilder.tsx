"use client";

import { useState } from "react";
import { Plus, Sparkles, SlidersHorizontal, X } from "lucide-react";
import {
  describeQuickAction,
  parseNaturalQuickAction,
  type ActivityQuickAction,
  type QuickActionBehavior,
} from "@/lib/quick-actions";

const BEHAVIOR_OPTIONS: Array<{ value: QuickActionBehavior; label: string }> = [
  { value: "interaction", label: "Record interaction" },
  { value: "count_increment", label: "Increment count (e.g. Applied)" },
  { value: "state_transition", label: "Update state / verification" },
  { value: "confirmation", label: "Confirm verification (clears pending)" },
  { value: "observation", label: "Record observation" },
  { value: "decision", label: "Record decision (e.g. No trade)" },
  { value: "issue", label: "Report open issue" },
  { value: "milestone", label: "Record milestone" },
  { value: "outcome", label: "Record outcome (e.g. Interview)" },
];

export function CustomActionBuilder({
  onAdd,
  onClose,
}: {
  onAdd: (action: ActivityQuickAction) => Promise<void> | void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"natural" | "visual">("natural");
  const [sentence, setSentence] = useState("");
  const [label, setLabel] = useState("");
  const [behavior, setBehavior] = useState<QuickActionBehavior>("interaction");
  const [nextState, setNextState] = useState("");
  const [incrementCounter, setIncrementCounter] = useState(false);
  const [requestOptionalNote, setRequestOptionalNote] = useState(false);
  const [createFollowUp, setCreateFollowUp] = useState(false);
  const [setsVerificationPending, setSetsVerificationPending] = useState(false);
  const [clearsVerificationPending, setClearsVerificationPending] = useState(false);
  const [saving, setSaving] = useState(false);

  const previewAction: ActivityQuickAction | null =
    mode === "natural"
      ? sentence.trim()
        ? parseNaturalQuickAction(sentence)
        : null
      : label.trim()
        ? {
            id: label
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .slice(0, 32) || "custom",
            label: label.trim().slice(0, 48),
            behavior,
            ...(nextState.trim() ? { nextState: nextState.trim().slice(0, 60) } : {}),
            ...(incrementCounter ? { incrementCounter: true } : {}),
            ...(requestOptionalNote ? { requestOptionalNote: true } : {}),
            ...(createFollowUp ? { createFollowUp: true } : {}),
            ...(setsVerificationPending ? { setsVerificationPending: true } : {}),
            ...(clearsVerificationPending ? { clearsVerificationPending: true } : {}),
          }
        : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!previewAction || saving) return;
    setSaving(true);
    try {
      await onAdd(previewAction);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl bg-[var(--surface-subtle)]/70 border border-border/70 p-4 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-surface p-0.5 border border-border/70">
          <button
            type="button"
            onClick={() => setMode("natural")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              mode === "natural" ? "bg-[var(--accent-soft)] text-accent" : "text-muted"
            }`}
          >
            <Sparkles size={13} /> Describe it
          </button>
          <button
            type="button"
            onClick={() => setMode("visual")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              mode === "visual" ? "bg-[var(--accent-soft)] text-accent" : "text-muted"
            }`}
          >
            <SlidersHorizontal size={13} /> Configure
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close custom action builder"
          className="rounded-lg p-1 text-muted hover:text-foreground cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {mode === "natural" ? (
        <div className="space-y-2">
          <input
            type="text"
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            placeholder="e.g. Every time I press this button, record that I checked my portfolio"
            className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent"
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Button name (e.g. Portfolio checked)"
              maxLength={48}
              className="rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
            <select
              value={behavior}
              onChange={(e) => {
                const next = e.target.value as QuickActionBehavior;
                setBehavior(next);
                setSetsVerificationPending(next === "state_transition");
                setClearsVerificationPending(next === "confirmation");
                if (next === "count_increment") setIncrementCounter(true);
              }}
              aria-label="Action behavior"
              className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none"
            >
              {BEHAVIOR_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          {behavior === "state_transition" && (
            <input
              type="text"
              value={nextState}
              onChange={(e) => setNextState(e.target.value)}
              placeholder="New state (optional, e.g. awaiting verification)"
              maxLength={60}
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
          )}
          <div className="flex flex-wrap gap-3 text-xs text-foreground">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={incrementCounter}
                onChange={(e) => setIncrementCounter(e.target.checked)}
              />
              Increment count
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={requestOptionalNote}
                onChange={(e) => setRequestOptionalNote(e.target.checked)}
              />
              Request optional note
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={createFollowUp}
                onChange={(e) => setCreateFollowUp(e.target.checked)}
              />
              Create follow-up
            </label>
            {behavior === "state_transition" && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={setsVerificationPending}
                  onChange={(e) => setSetsVerificationPending(e.target.checked)}
                />
                Needs verification
              </label>
            )}
          </div>
        </div>
      )}

      {previewAction && (
        <div className="rounded-xl bg-surface px-3.5 py-2.5 text-xs space-y-1 border border-border/60">
          <p className="font-semibold text-foreground">Button: “{previewAction.label}”</p>
          <p className="text-muted">{describeQuickAction(previewAction)}</p>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl px-3.5 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!previewAction || saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background disabled:opacity-40 cursor-pointer"
        >
          <Plus size={13} /> Add action
        </button>
      </div>
    </form>
  );
}
