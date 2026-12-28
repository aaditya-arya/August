"use client";

import {
  BookOpen,
  Briefcase,
  Compass,
  Dna,
  Dumbbell,
  Feather,
  Film,
  Flame,
  Flower2,
  Globe,
  Heart,
  Layers,
  Leaf,
  Mic,
  Music,
  Radar,
  Sparkles,
  Sun,
  Target,
  Terminal,
  TrendingUp,
} from "lucide-react";
import {
  resolveWorkspaceIdentity,
  type OutlineIconId,
  type ResolvedWorkspaceIdentity,
  type WorkspaceIdentityInput,
} from "@/lib/workspace-identity";

export function OutlineIconGlyph({
  id,
  size = 16,
  className = "",
}: {
  id: OutlineIconId;
  size?: number;
  className?: string;
}) {
  const cls = `shrink-0 ${className}`;
  switch (id) {
    case "lotus":
      return <Flower2 size={size} className={cls} aria-hidden="true" />;
    case "leaf":
      return <Leaf size={size} className={cls} aria-hidden="true" />;
    case "flame":
      return <Flame size={size} className={cls} aria-hidden="true" />;
    case "book":
      return <BookOpen size={size} className={cls} aria-hidden="true" />;
    case "briefcase":
      return <Briefcase size={size} className={cls} aria-hidden="true" />;
    case "trending":
      return <TrendingUp size={size} className={cls} aria-hidden="true" />;
    case "terminal":
      return <Terminal size={size} className={cls} aria-hidden="true" />;
    case "mic":
      return <Mic size={size} className={cls} aria-hidden="true" />;
    case "radar":
      return <Radar size={size} className={cls} aria-hidden="true" />;
    case "feather":
      return <Feather size={size} className={cls} aria-hidden="true" />;
    case "dna":
      return <Dna size={size} className={cls} aria-hidden="true" />;
    case "music":
      return <Music size={size} className={cls} aria-hidden="true" />;
    case "compass":
      return <Compass size={size} className={cls} aria-hidden="true" />;
    case "heart":
      return <Heart size={size} className={cls} aria-hidden="true" />;
    case "sparkles":
      return <Sparkles size={size} className={cls} aria-hidden="true" />;
    case "dumbbell":
      return <Dumbbell size={size} className={cls} aria-hidden="true" />;
    case "film":
      return <Film size={size} className={cls} aria-hidden="true" />;
    case "target":
      return <Target size={size} className={cls} aria-hidden="true" />;
    case "sun":
      return <Sun size={size} className={cls} aria-hidden="true" />;
    case "globe":
      return <Globe size={size} className={cls} aria-hidden="true" />;
    default:
      return <Layers size={size} className={cls} aria-hidden="true" />;
  }
}

export function WorkspaceIcon({
  activity,
  resolved,
  icon,
  size = 16,
  className = "",
  hideWhenNone = false,
}: {
  activity: WorkspaceIdentityInput;
  resolved?: ResolvedWorkspaceIdentity;
  icon?: string;
  size?: number;
  className?: string;
  hideWhenNone?: boolean;
}) {
  const identity =
    resolved ||
    resolveWorkspaceIdentity(icon !== undefined ? { ...activity, icon } : activity);

  if (identity.activeKind === "none") {
    if (hideWhenNone) return null;
    return (
      <span
        aria-hidden="true"
        className={`inline-block rounded-full border border-dashed border-border/80 shrink-0 ${className}`}
        style={{ width: `${Math.max(12, size - 2)}px`, height: `${Math.max(12, size - 2)}px` }}
      />
    );
  }

  if (identity.activeKind === "emoji" && identity.emoji) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center leading-none select-none shrink-0 ${className}`}
        style={{ fontSize: `${Math.max(14, size + 2)}px` }}
      >
        {identity.emoji}
      </span>
    );
  }

  return <OutlineIconGlyph id={identity.outlineIcon} size={size} className={className} />;
}
