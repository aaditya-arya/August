"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  OPTIONAL_ONBOARDING_EXAMPLES,
  suggestActivityFromInput,
  type OnboardingSuggestion,
} from "@/lib/onboarding";
import { inferQuickActionFromLabel } from "@/lib/quick-actions";
import { notifyUniverseUpdated, runUniverseAction } from "@/lib/use-activity-hub";

export function ZeroPressureOnboarding({
  onCreated,
  onSkip,
  onStartQuickCapture,
}: {
  onCreated: () => void;
  onSkip: () => void;
  onStartQuickCapture: () => void;
}) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [proposal, setProposal] = useState<OnboardingSuggestion | null>(null);
  const [editName, setEditName] = useState("");
  const [editActions, setEditActions] = useState<string[]>([]);
  const [newActionLabel, setNewActionLabel] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showExamples, setShowExamples] = useState(false);

  function handlePropose(e: React.FormEvent) {
    e.preventDefault();
    const suggestion = suggestActivityFromInput(input);
    if (!suggestion) return;
    setProposal(suggestion);
    setEditName(suggestion.suggestedName);
    setEditActions(suggestion.suggestedActions.map((a) => a.label));
    setEditing(false);
    setError(null);
  }

  async function handleAccept() {
    if (!proposal || saving) return;
    const finalName = editName.trim() || proposal.suggestedName;
    const actionDefs = editActions
      .map((l) => l.trim())
      .filter(Boolean)
      .map(inferQuickActionFromLabel);
    setSaving(true);
    setError(null);
    try {
      const res = await runUniverseAction(
        "create_activity",
        "",
        JSON.stringify({
          name: finalName,
          description: proposal.description,
          nature: proposal.nature,
          kind: proposal.kind,
          quickActions: actionDefs,
        }),
      );
      notifyUniverseUpdated();
      onCreated();
      if (typeof res?.createdId === "string" && res.createdId) {
        router.push(`/activities/${encodeURIComponent(res.createdId)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start tracking right now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-label="Getting started"
      className="august-card rounded-3xl p-6 md:p-8 space-y-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <h2 className="text-2xl md:text-3xl font-serif font-medium text-foreground tracking-tight">
            What are you working on?
          </h2>
          <p className="text-sm md:text-base text-muted leading-relaxed">
            Optional — share a single thing, or skip entirely. August never asks for your background, job, or life story.
          </p>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="text-xs font-medium text-muted hover:text-foreground shrink-0 cursor-pointer"
        >
          Skip
        </button>
      </div>

      {!proposal ? (
        <form onSubmit={handlePropose} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Building an operating system…"
            aria-label="What are you working on?"
            className="flex-1 rounded-2xl border border-border bg-background px-4 py-3 text-base text-foreground placeholder:text-muted/70 outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-white dark:text-background disabled:opacity-40 cursor-pointer shrink-0"
          >
            Continue <ArrowRight size={15} />
          </button>
        </form>
      ) : (
        <div className="rounded-2xl border border-border/80 bg-[var(--surface-subtle)]/55 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Sparkles size={15} className="text-accent" /> Would you like to track this?
            </p>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="text-xs font-medium text-accent hover:underline cursor-pointer"
            >
              {editing ? "Done editing" : "Edit"}
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted">Suggested name</p>
              {editing ? (
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-base font-medium text-foreground outline-none focus:border-accent"
                />
              ) : (
                <p className="text-lg font-serif font-medium text-foreground mt-0.5">
                  {editName}
                </p>
              )}
            </div>

            <div>
              <p className="text-xs uppercase tracking-wider text-muted mb-1.5">
                Suggested quick actions
              </p>
              <div className="flex flex-wrap gap-2">
                {editActions.map((act) => (
                  <span
                    key={act}
                    className="inline-flex items-center gap-1.5 rounded-full bg-surface border border-border px-3.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    <Zap size={11} className="text-accent" />
                    {act}
                    {editing && (
                      <button
                        type="button"
                        aria-label={`Remove ${act}`}
                        onClick={() => setEditActions((prev) => prev.filter((x) => x !== act))}
                        className="text-muted hover:text-foreground cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {editing && (
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={newActionLabel}
                    onChange={(e) => setNewActionLabel(e.target.value)}
                    placeholder="Add another action…"
                    className="flex-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    disabled={!newActionLabel.trim()}
                    onClick={() => {
                      const lbl = newActionLabel.trim();
                      if (!lbl) return;
                      if (!editActions.some((a) => a.toLowerCase() === lbl.toLowerCase())) {
                        setEditActions((prev) => [...prev, lbl]);
                      }
                      setNewActionLabel("");
                    }}
                    className="august-pill rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAccept()}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white dark:text-background disabled:opacity-40 cursor-pointer"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Start tracking
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setProposal(null);
                setError(null);
              }}
              className="august-pill rounded-xl px-4 py-2 text-sm font-medium cursor-pointer"
            >
              Try another
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSkip}
              className="rounded-xl px-3 py-2 text-sm text-muted hover:text-foreground cursor-pointer"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Lightweight alternatives — zero mandatory profile setup */}
      <div className="pt-2 border-t border-border/60 space-y-3">
        <p className="text-xs font-medium uppercase tracking-wider text-muted">
          Or start another way
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/world"
            className="august-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium"
          >
            <Plus size={13} /> Start an activity
          </Link>
          <button
            type="button"
            onClick={onStartQuickCapture}
            className="august-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium cursor-pointer"
          >
            <Zap size={13} /> Record something that happened
          </button>
          <button
            type="button"
            onClick={() => setShowExamples((v) => !v)}
            className="august-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium cursor-pointer"
          >
            <Eye size={13} /> {showExamples ? "Hide example" : "Explore an optional example"}
          </button>
          <Link
            href="/memories"
            className="august-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium"
          >
            <PenLine size={13} /> Write a note
          </Link>
          <button
            type="button"
            onClick={onSkip}
            className="rounded-full px-3.5 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
          >
            Continue without personalization
          </button>
        </div>
      </div>

      {/* Optional in-memory preview (never saved to the user's account) */}
      {showExamples && (
        <div className="rounded-2xl border border-border/70 bg-background/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">
              Example preview — read-only, nothing is saved to your account.
            </p>
            <button
              type="button"
              onClick={() => setShowExamples(false)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {OPTIONAL_ONBOARDING_EXAMPLES.map((ex) => (
              <div key={ex.id} className="august-card rounded-xl p-4 space-y-2.5">
                <div>
                  <p className="text-sm font-semibold text-foreground">{ex.name}</p>
                  <p className="text-xs text-muted">{ex.subtitle}</p>
                </div>
                <p className="text-xs text-foreground/85 leading-relaxed">{ex.latestUpdate}</p>
                <div className="flex flex-wrap gap-1">
                  {ex.quickActions.map((qa) => (
                    <span
                      key={qa}
                      className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] text-muted"
                    >
                      {qa}
                    </span>
                  ))}
                </div>
                <ul className="space-y-1 text-[11px] text-[var(--sage-ink)]">
                  {ex.confirmedCapabilities.map((c) => (
                    <li key={c}>✓ {c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
