"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useId, useRef, useState } from "react";
import { RotateCcw, Slash } from "lucide-react";
import type { WorkspaceCoverTheme } from "@/lib/workspace-identity";

/**
 * August V2 local artwork collection — uses the supplied transparent 448×448 WebP miniatures
 * copied into /public/art/*.webp. Art NEVER determines semantic behavior.
 */
export type WorkspaceArtMotif =
  | "lake"
  | "yoga"
  | "film"
  | "notebook"
  | "build"
  | "briefcase"
  | "game"
  | "telescope"
  | "photos";

export type WorkspaceArtOption = {
  motif: WorkspaceArtMotif;
  label: string;
  src: string;
  tintVar: string;
};

export const WORKSPACE_ART_COLLECTION: readonly WorkspaceArtOption[] = [
  { motif: "lake", label: "Mountain lake", src: "/art/lake.webp", tintVar: "var(--tint-mist)" },
  { motif: "yoga", label: "Practice mat", src: "/art/yoga.webp", tintVar: "var(--tint-blush)" },
  { motif: "film", label: "Showcase & media", src: "/art/film.webp", tintVar: "var(--tint-lilac)" },
  { motif: "notebook", label: "Ochre notebook", src: "/art/notebook.webp", tintVar: "var(--tint-apricot)" },
  { motif: "build", label: "Workbench & code", src: "/art/build.webp", tintVar: "var(--tint-mist)" },
  { motif: "briefcase", label: "Career & roles", src: "/art/briefcase.webp", tintVar: "var(--tint-linen)" },
  { motif: "game", label: "Play & leisure", src: "/art/game.webp", tintVar: "var(--tint-lilac)" },
  { motif: "telescope", label: "Research & watch", src: "/art/telescope.webp", tintVar: "var(--tint-mist)" },
  { motif: "photos", label: "Personal moments", src: "/art/photos.webp", tintVar: "var(--tint-linen)" },
] as const;

const ART_BY_MOTIF = new Map<WorkspaceArtMotif, WorkspaceArtOption>(
  WORKSPACE_ART_COLLECTION.map((o) => [o.motif, o]),
);

const LEGACY_TO_V2: Record<string, WorkspaceArtMotif> = {
  workbench: "build",
  postcard: "photos",
  desk: "film",
  garden: "yoga",
  horizon: "lake",
};

function normalizeMotif(raw: string): WorkspaceArtMotif {
  if (ART_BY_MOTIF.has(raw as WorkspaceArtMotif)) return raw as WorkspaceArtMotif;
  return LEGACY_TO_V2[raw] || "notebook";
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic visual motif resolver across Home, My World, and Workspace Detail.
 * Purely visual — NEVER decides semantic behavior or capability selection.
 * Avoids giving every software/project workspace the same monitor miniature.
 */
export function resolveWorkspaceMotif(input: {
  id?: string;
  layout?: string;
  objectiveHint?: string | null;
  nature?: string | null;
  kind?: string | null;
  name?: string | null;
  coverTheme?: WorkspaceCoverTheme | string | null;
}): WorkspaceArtMotif {
  // 1. Respect explicit user V2 miniature override
  if (input.coverTheme && input.coverTheme.startsWith("art:")) {
    const chosen = input.coverTheme.slice(4);
    if (ART_BY_MOTIF.has(chosen as WorkspaceArtMotif)) {
      return chosen as WorkspaceArtMotif;
    }
  }

  const hint = (input.objectiveHint || "").toLowerCase();
  const layout = (input.layout || "").toLowerCase();
  const nature = (input.nature || "").toLowerCase();
  const text = `${input.name || ""} ${input.kind || ""}`.toLowerCase();

  // 2. Domain-specific tactile match without hardcoding single examples
  if (/\b(yoga|meditat|stretch|breath|pilates|mindful|mat)\b/.test(text)) return "yoga";
  if (hint === "health_routine" || /\b(vestibular|physio|rehab|exercise|walk|run|swim|water|sleep|recovery)\b/.test(text)) {
    return "lake";
  }
  if (layout === "practice" || hint === "recurring_practice") {
    return /\b(read|write|journal|study|guitar|music|piano|sketch)\b/.test(text) ? "notebook" : "yoga";
  }
  if (/\b(game|gameplay|play|console|steam|zelda|cod|rpg|switch)\b/.test(text)) return "game";
  if (/\b(video|film|cinema|movie|showcase|freelanc|portfolio|3d|design|edit|reel|animation)\b/.test(text) || hint === "creative_project") {
    return "film";
  }
  if (hint === "job_search" || /\b(job|career|interview|resume|application|recruit|offer|hiring)\b/.test(text)) {
    return "briefcase";
  }
  if (hint === "monitoring" || nature === "research" || /\b(monitor|research|watch|invest|portfolio|stock|market|track|paper|science|astronomy)\b/.test(text)) {
    return "telescope";
  }
  if (layout === "responsibility" || hint === "finite_responsibility" || /\b(form|college|exam|passport|renew|tax|bill|document|paperwork|submit)\b/.test(text)) {
    return "notebook";
  }
  if (layout === "setup" || hint === "setup_onboarding") {
    return "film";
  }
  if (layout === "memory_only" || hint === "experience_or_purchase" || nature === "interest" || nature === "event" || nature === "observation") {
    return /\b(watch|film|movie|anime|series|show)\b/.test(text) ? "film" : "photos";
  }
  if (hint === "software_project" || nature === "project") {
    // Rotate cleanly across build / telescope / notebook so software projects don't all look identical
    const palette: WorkspaceArtMotif[] = ["build", "telescope", "notebook", "film"];
    const seed = stableHash((input.id || input.name || "project").toLowerCase());
    return palette[seed % palette.length];
  }

  return "photos";
}

export function getWorkspaceArtOption(motif: WorkspaceArtMotif | string): WorkspaceArtOption {
  return ART_BY_MOTIF.get(normalizeMotif(motif)) || WORKSPACE_ART_COLLECTION[0];
}

export function getWorkspaceTintStyle(motif: WorkspaceArtMotif | string): { backgroundColor: string } {
  const opt = getWorkspaceArtOption(motif);
  return { backgroundColor: opt.tintVar };
}

/**
 * Substantial transparent WebP miniature — preserves aspect ratio & transparency,
 * reserves width/height to prevent layout shifts, and lazy-loads cleanly.
 */
export function WorkspaceMiniature({
  motif,
  size = 96,
  className = "",
  priority = false,
  alt = "",
}: {
  motif: WorkspaceArtMotif | string;
  size?: number;
  className?: string;
  priority?: boolean;
  alt?: string;
}) {
  const opt = getWorkspaceArtOption(motif);
  return (
    <img
      src={opt.src}
      alt={alt}
      width={size}
      height={size}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      aria-hidden={alt === "" ? true : undefined}
      className={`object-contain select-none pointer-events-none drop-shadow-[0_8px_16px_rgba(48,32,45,0.14)] dark:drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
}

/**
 * Compact square thumbnail for compact lists, Home mini cards, and secondary routes.
 */
export function WorkspaceArtThumb({
  motif,
  size = 48,
  className = "",
  priority = false,
}: {
  motif: WorkspaceArtMotif | string;
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  const opt = getWorkspaceArtOption(motif);
  return (
    <div
      style={{ width: size, height: size, backgroundColor: opt.tintVar }}
      className={`shrink-0 rounded-2xl flex items-center justify-center overflow-hidden p-1.5 ${className}`}
      aria-hidden="true"
    >
      <img
        src={opt.src}
        alt=""
        width={Math.round(size * 0.84)}
        height={Math.round(size * 0.84)}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className="w-full h-full object-contain select-none"
      />
    </div>
  );
}

/**
 * Tinted editorial header banner for Workspace Detail pages combining soft motif tint
 * with the same transparent miniature shown on Home and My World.
 */
export function WorkspaceArtCover({
  motif,
  className = "",
  hidden = false,
}: {
  motif: WorkspaceArtMotif | string;
  className?: string;
  hidden?: boolean;
}) {
  if (hidden) return null;
  const opt = getWorkspaceArtOption(motif);
  return (
    <div
      style={{ backgroundColor: opt.tintVar }}
      className={`relative h-28 sm:h-32 w-full rounded-[24px] border border-border/45 flex items-center justify-end pr-6 sm:pr-10 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <div
        className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full opacity-35 blur-2xl"
        style={{ backgroundColor: "var(--surface)" }}
      />
      <img
        src={opt.src}
        alt=""
        width={132}
        height={132}
        loading="eager"
        decoding="async"
        className="relative z-10 h-[86%] w-auto max-w-[140px] object-contain select-none drop-shadow-[0_10px_18px_rgba(48,32,45,0.16)]"
      />
    </div>
  );
}

/**
 * Interactive V2 artwork picker — click header artwork or motif thumbnail to pick any of the
 * 9 supplied miniatures, remove artwork, or reset to automatic selection.
 */
export function WorkspaceArtPicker({
  activityName,
  currentMotif,
  coverTheme,
  disabled = false,
  align = "left",
  trigger,
  onChangeCoverTheme,
}: {
  activityName: string;
  currentMotif: WorkspaceArtMotif;
  coverTheme?: WorkspaceCoverTheme;
  disabled?: boolean;
  align?: "left" | "right";
  trigger?: React.ReactNode;
  onChangeCoverTheme: (next: WorkspaceCoverTheme) => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function select(next: WorkspaceCoverTheme) {
    setBusy(true);
    try {
      await onChangeCoverTheme(next);
      setOpen(false);
      triggerRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={containerRef} className="relative inline-flex" onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled || busy}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`Change artwork for ${activityName}`}
        title="Change artwork"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="group inline-flex items-center justify-center rounded-2xl focus-visible:outline-2 focus-visible:outline-accent cursor-pointer transition-transform hover:scale-[1.02]"
      >
        {trigger || (
          coverTheme === "none" ? (
            <span className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-dashed border-border bg-surface/80 px-3 text-xs font-medium text-muted hover:text-foreground">
              Add artwork
            </span>
          ) : (
            <WorkspaceArtThumb motif={currentMotif} size={56} className="ring-1 ring-border/60 group-hover:ring-accent/50" />
          )
        )}
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={`Artwork options for ${activityName}`}
          className={`absolute top-full mt-2 z-50 w-[308px] rounded-2xl border border-border bg-surface p-3.5 shadow-xl space-y-3 ${
            align === "right" ? "right-0" : "left-0"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-foreground">Workspace artwork</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void select("auto")}
                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                title="Reset to default motif"
              >
                <RotateCcw size={11} /> Reset
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void select("none")}
                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                title="Remove artwork"
              >
                <Slash size={11} /> Remove
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {WORKSPACE_ART_COLLECTION.map((opt) => {
              const selected =
                coverTheme !== "none" &&
                (coverTheme === `art:${opt.motif}` || (!coverTheme?.startsWith("art:") && currentMotif === opt.motif));
              return (
                <button
                  key={opt.motif}
                  type="button"
                  disabled={busy}
                  onClick={() => void select(`art:${opt.motif}` as WorkspaceCoverTheme)}
                  style={{ backgroundColor: opt.tintVar }}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl p-2 text-center transition-all cursor-pointer ${
                    selected
                      ? "ring-2 ring-accent shadow-sm"
                      : "ring-1 ring-border/50 hover:ring-accent/45"
                  }`}
                >
                  <img
                    src={opt.src}
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                    decoding="async"
                    className="h-12 w-12 object-contain"
                  />
                  <span className="text-[10.5px] font-medium text-foreground leading-tight line-clamp-1">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
