"use client";

import { useEffect, useId, useRef, useState } from "react";
import { RotateCcw, Slash } from "lucide-react";
import { OutlineIconGlyph, WorkspaceIcon } from "@/components/WorkspaceIcon";
import {
  formatWorkspaceDisplayTitle,
  OUTLINE_ICON_IDS,
  OUTLINE_ICON_LABELS,
  resolveWorkspaceIdentity,
  type OutlineIconId,
  type ResolvedWorkspaceIdentity,
  type WorkspaceIconMode,
  type WorkspaceIdentityInput,
} from "@/lib/workspace-identity";

export type WorkspaceIconSelection = {
  iconMode: WorkspaceIconMode;
  icon?: string;
  outlineIcon?: OutlineIconId | "";
};

export function WorkspaceIconPicker({
  activity,
  resolved,
  onSelect,
  size = 20,
  buttonClassName = "",
  align = "left",
  disabled = false,
  compact = false,
}: {
  activity: WorkspaceIdentityInput;
  resolved?: ResolvedWorkspaceIdentity;
  onSelect: (patch: WorkspaceIconSelection) => Promise<void> | void;
  size?: number;
  buttonClassName?: string;
  align?: "left" | "right";
  disabled?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"emoji" | "outline">("emoji");
  const [saving, setSaving] = useState(false);
  const [showAllOutlines, setShowAllOutlines] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  const identity = resolved || resolveWorkspaceIdentity(activity);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function pick(patch: WorkspaceIconSelection) {
    setSaving(true);
    try {
      await onSelect(patch);
      setOpen(false);
      triggerRef.current?.focus();
    } finally {
      setSaving(false);
    }
  }

  const extraOutlines = OUTLINE_ICON_IDS.filter(
    (id) => !identity.suggestedOutlines.includes(id),
  );

  return (
    <div
      ref={containerRef}
      className="relative inline-flex shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled || saving}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`Change icon for ${activity.name}`}
        title="Change icon"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setTab(identity.activeKind === "outline" ? "outline" : "emoji");
          setShowAllOutlines(false);
          setOpen((v) => !v);
        }}
        className={
          buttonClassName ||
          (compact
            ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] border border-border/60 text-foreground hover:border-accent/50 hover:bg-[var(--accent-soft)]/50 transition-colors cursor-pointer"
            : "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-subtle)] border border-border/70 text-foreground hover:border-accent/50 hover:bg-[var(--accent-soft)]/45 transition-colors cursor-pointer")
        }
      >
        {identity.activeKind === "none" ? (
          <span className="text-[11px] font-medium text-muted/80" aria-hidden="true">
            +
          </span>
        ) : (
          <WorkspaceIcon activity={activity} resolved={identity} size={size} />
        )}
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={`Choose icon for ${activity.name}`}
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full mt-2 z-50 w-[296px] rounded-2xl border border-border bg-surface p-3 shadow-xl space-y-3 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {/* Notion-style tabs + Remove */}
          <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-2">
            <div className="flex items-center gap-1" role="tablist" aria-label="Icon style">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "emoji"}
                onClick={() => setTab("emoji")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  tab === "emoji"
                    ? "bg-[var(--accent-soft)] text-accent font-semibold"
                    : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
                }`}
              >
                Emojis
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "outline"}
                onClick={() => setTab("outline")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  tab === "outline"
                    ? "bg-[var(--accent-soft)] text-accent font-semibold"
                    : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
                }`}
              >
                Outline
              </button>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void pick({ iconMode: "none", icon: "", outlineIcon: "" })}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              <Slash size={11} /> Remove
            </button>
          </div>

          {tab === "emoji" ? (
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-muted px-0.5">
                Suggested for {formatWorkspaceDisplayTitle(activity.name)}
              </p>
              <div className="grid grid-cols-6 gap-1.5" role="listbox" aria-label="Suggested emojis">
                {identity.suggestedEmojis.map((emoji) => {
                  const selected =
                    identity.activeKind === "emoji" && identity.emoji === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      aria-label={`Select ${emoji}`}
                      disabled={saving}
                      onClick={() =>
                        void pick({
                          iconMode: "custom",
                          icon: emoji,
                          outlineIcon: "",
                        })
                      }
                      className={`h-10 w-10 rounded-xl text-[20px] leading-none flex items-center justify-center transition-all cursor-pointer ${
                        selected
                          ? "bg-[var(--accent-soft)] ring-1.5 ring-accent scale-[1.03]"
                          : "hover:bg-[var(--surface-subtle)] active:scale-95"
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-muted px-0.5">
                Clean outline icons
              </p>
              <div className="grid grid-cols-5 gap-1.5" role="listbox" aria-label="Suggested outline icons">
                {identity.suggestedOutlines.map((outlineId) => {
                  const selected =
                    identity.activeKind === "outline" && identity.outlineIcon === outlineId;
                  return (
                    <button
                      key={outlineId}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      aria-label={OUTLINE_ICON_LABELS[outlineId]}
                      title={OUTLINE_ICON_LABELS[outlineId]}
                      disabled={saving}
                      onClick={() =>
                        void pick({
                          iconMode: "custom",
                          icon: "",
                          outlineIcon: outlineId,
                        })
                      }
                      className={`h-10 w-full rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                        selected
                          ? "bg-[var(--accent-soft)] text-accent ring-1.5 ring-accent"
                          : "text-foreground/80 hover:bg-[var(--surface-subtle)] hover:text-foreground"
                      }`}
                    >
                      <OutlineIconGlyph id={outlineId} size={18} />
                    </button>
                  );
                })}
              </div>

              {showAllOutlines ? (
                <div className="pt-1 border-t border-border/60 grid grid-cols-5 gap-1.5">
                  {extraOutlines.map((outlineId) => {
                    const selected =
                      identity.activeKind === "outline" && identity.outlineIcon === outlineId;
                    return (
                      <button
                        key={outlineId}
                        type="button"
                        aria-label={OUTLINE_ICON_LABELS[outlineId]}
                        title={OUTLINE_ICON_LABELS[outlineId]}
                        disabled={saving}
                        onClick={() =>
                          void pick({
                            iconMode: "custom",
                            icon: "",
                            outlineIcon: outlineId,
                          })
                        }
                        className={`h-9 w-full rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                          selected
                            ? "bg-[var(--accent-soft)] text-accent ring-1 ring-accent"
                            : "text-muted hover:bg-[var(--surface-subtle)] hover:text-foreground"
                        }`}
                      >
                        <OutlineIconGlyph id={outlineId} size={16} />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAllOutlines(true)}
                  className="text-[11px] font-medium text-muted hover:text-accent transition-colors cursor-pointer px-0.5"
                >
                  More outline icons…
                </button>
              )}
            </div>
          )}

          {/* Footer: Restore automatic selection */}
          <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2">
            <span className="text-[11px] text-muted">
              {identity.mode === "auto"
                ? "Automatic"
                : identity.mode === "none"
                  ? "Icon hidden"
                  : "Custom"}
            </span>
            {identity.mode !== "auto" && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void pick({ iconMode: "auto", icon: "", outlineIcon: "" })}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-accent hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
              >
                <RotateCcw size={11} /> Restore automatic
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
