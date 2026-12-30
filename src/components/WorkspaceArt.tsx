"use client";

import type { WorkspaceCoverTheme } from "@/lib/workspace-identity";

export type WorkspaceMotif =
  | "lake"
  | "notebook"
  | "workbench"
  | "postcard"
  | "desk"
  | "garden"
  | "horizon";

/**
 * Deterministic, purely visual local art assignment shared across Home, My World, and Detail.
 * Art choices NEVER determine functionality or workspace capabilities.
 */
export function resolveWorkspaceMotif(input: {
  layout?: string;
  objective?: string;
  name?: string;
  kind?: string;
  coverTheme?: WorkspaceCoverTheme | string;
}): WorkspaceMotif {
  if (input.coverTheme === "forest") return "garden";
  if (input.coverTheme === "sunrise") return "lake";
  if (input.coverTheme === "dusk") return "postcard";

  if (input.layout === "responsibility") return "notebook";
  if (input.layout === "practice") return "lake";
  if (input.layout === "setup") return "desk";
  if (input.layout === "memory_only") return "postcard";

  if (input.objective === "monitoring") return "horizon";
  if (input.objective === "software_development" || input.objective === "research_competition") {
    return "workbench";
  }
  if (input.objective === "creative_deliverable" || input.objective === "learning_practice") {
    return "garden";
  }

  const text = `${input.name || ""} ${input.kind || ""}`.toLowerCase();
  if (/\b(exercise|vestibular|yoga|walk|run|swim|breath|physio|health|habit)\b/.test(text)) return "lake";
  if (/\b(form|bill|tax|renew|deadline|application|submission|exam|college)\b/.test(text)) return "notebook";
  if (/\b(os|app|code|build|api|voice|software|project|agent|system)\b/.test(text)) return "workbench";
  if (/\b(profile|setup|onboard|account|store)\b/.test(text)) return "desk";
  if (/\b(portfolio|trade|market|stock|invest)\b/.test(text)) return "horizon";
  if (/\b(game|movie|book|song|wish|palace|watch|travel|memory)\b/.test(text)) return "postcard";
  return "garden";
}

function MotifSvg({ motif, variant }: { motif: WorkspaceMotif; variant: "thumb" | "cover" }) {
  const vb = variant === "cover" ? "0 0 640 160" : "0 0 64 64";

  if (motif === "lake") {
    return variant === "cover" ? (
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="w-full h-full block">
        <defs>
          <linearGradient id="wa-lake-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#efe7dc" />
            <stop offset="55%" stopColor="#dde5e2" />
            <stop offset="100%" stopColor="#c7d5d6" />
          </linearGradient>
          <linearGradient id="wa-lake-water" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6f8c96" />
            <stop offset="100%" stopColor="#46606d" />
          </linearGradient>
        </defs>
        <rect width="640" height="160" fill="url(#wa-lake-sky)" />
        <circle cx="495" cy="46" r="18" fill="#fbf2df" opacity="0.9" />
        <path d="M0 98 Q150 62 320 88 T640 76 L640 160 L0 160 Z" fill="#9fb2aa" opacity="0.65" />
        <path d="M0 112 Q200 84 410 106 T640 94 L640 160 L0 160 Z" fill="#6d867e" opacity="0.6" />
        <path d="M70 160 Q210 118 350 132 T600 120 L640 160 Z" fill="url(#wa-lake-water)" opacity="0.92" />
        <path d="M210 138 Q275 135 340 140 M390 134 Q455 131 510 136" stroke="#f7eedd" strokeWidth="1.5" strokeOpacity="0.45" fill="none" strokeLinecap="round" />
      </svg>
    ) : (
      <svg viewBox={vb} aria-hidden="true" className="w-full h-full block">
        <rect width="64" height="64" fill="#e5ecea" />
        <circle cx="46" cy="18" r="6" fill="#f7e7c8" />
        <path d="M0 36 Q18 24 38 33 T64 29 L64 64 L0 64 Z" fill="#8ca79f" />
        <path d="M0 44 Q22 36 44 45 T64 41 L64 64 L0 64 Z" fill="#526f7a" />
        <path d="M12 52 Q26 50 40 53 M34 57 Q44 56 54 58" stroke="#f7efe0" strokeWidth="1.5" strokeOpacity="0.55" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (motif === "notebook") {
    return variant === "cover" ? (
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="w-full h-full block">
        <defs>
          <linearGradient id="wa-nb-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f5e7cf" />
            <stop offset="60%" stopColor="#ebd3b0" />
            <stop offset="100%" stopColor="#dfc093" />
          </linearGradient>
        </defs>
        <rect width="640" height="160" fill="url(#wa-nb-bg)" />
        <rect x="44" y="22" width="190" height="122" rx="10" fill="#fbf6ec" stroke="#c8ab81" strokeWidth="1.5" />
        <rect x="44" y="22" width="18" height="122" rx="4" fill="#8b3252" opacity="0.85" />
        <path d="M196 22 L196 74 L205 66 L214 74 L214 22 Z" fill="#c98f3a" />
        <path d="M78 52 H174 M78 72 H164 M78 92 H152 M78 112 H138" stroke="#b99e77" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        <circle cx="515" cy="96" r="54" fill="#c98f3a" opacity="0.14" />
        <path d="M360 128 Q455 86 585 112" stroke="#8b3252" strokeWidth="1.5" strokeOpacity="0.28" fill="none" />
      </svg>
    ) : (
      <svg viewBox={vb} aria-hidden="true" className="w-full h-full block">
        <rect width="64" height="64" fill="#f2dfc1" />
        <rect x="13" y="10" width="38" height="44" rx="5" fill="#fbf6ec" stroke="#c6a678" strokeWidth="1.5" />
        <rect x="13" y="10" width="7" height="44" rx="2" fill="#8b3252" />
        <path d="M39 10 V27 L42.5 24 L46 27 V10 Z" fill="#d49b3f" />
        <path d="M25 26 H36 M25 34 H43 M25 42 H39" stroke="#bfa47c" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (motif === "workbench") {
    return variant === "cover" ? (
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="w-full h-full block">
        <defs>
          <linearGradient id="wa-wb-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#26222c" />
            <stop offset="65%" stopColor="#352b3b" />
            <stop offset="100%" stopColor="#463345" />
          </linearGradient>
        </defs>
        <rect width="640" height="160" fill="url(#wa-wb-bg)" />
        <path d="M0 112 H640" stroke="#e2b96f" strokeOpacity="0.28" strokeWidth="1.5" />
        <rect x="64" y="34" width="168" height="78" rx="6" fill="#1d1a22" stroke="#d8ad62" strokeOpacity="0.45" />
        <path d="M84 56 H196 M84 72 H170 M84 88 H148" stroke="#e8c888" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
        <circle cx="520" cy="48" r="36" fill="#f1cf84" opacity="0.16" />
        <circle cx="520" cy="48" r="10" fill="#f4d898" opacity="0.72" />
      </svg>
    ) : (
      <svg viewBox={vb} aria-hidden="true" className="w-full h-full block">
        <rect width="64" height="64" fill="#2d2633" />
        <rect x="11" y="14" width="42" height="28" rx="4" fill="#1f1b24" stroke="#d7aa5c" strokeWidth="1.5" strokeOpacity="0.75" />
        <path d="M18 24 H40 M18 31 H34" stroke="#efd18c" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
        <path d="M8 49 H56" stroke="#b38c67" strokeWidth="3" strokeLinecap="round" />
        <circle cx="48" cy="18" r="3.5" fill="#f3d48c" opacity="0.85" />
      </svg>
    );
  }

  if (motif === "postcard") {
    return variant === "cover" ? (
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="w-full h-full block">
        <defs>
          <linearGradient id="wa-pc-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#35263d" />
            <stop offset="55%" stopColor="#65415c" />
            <stop offset="100%" stopColor="#c48a78" />
          </linearGradient>
        </defs>
        <rect width="640" height="160" fill="url(#wa-pc-sky)" />
        <circle cx="470" cy="48" r="16" fill="#f9e6ba" opacity="0.9" />
        <circle cx="132" cy="34" r="1.6" fill="#fff5dd" opacity="0.8" />
        <circle cx="212" cy="48" r="1.3" fill="#fff5dd" opacity="0.6" />
        <circle cx="348" cy="28" r="1.5" fill="#fff5dd" opacity="0.7" />
        <path d="M0 112 Q180 76 370 104 T640 88 L640 160 L0 160 Z" fill="#462d47" opacity="0.8" />
        <path d="M0 130 Q230 100 450 124 T640 112 L640 160 L0 160 Z" fill="#291b2e" />
        <rect x="136" y="102" width="18" height="14" rx="1.5" fill="#1e1422" />
        <rect x="142" y="106" width="6" height="6" rx="0.8" fill="#f7cb72" />
      </svg>
    ) : (
      <svg viewBox={vb} aria-hidden="true" className="w-full h-full block">
        <defs>
          <linearGradient id="wa-pc-t" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3d2b45" />
            <stop offset="65%" stopColor="#774c67" />
            <stop offset="100%" stopColor="#cc9682" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#wa-pc-t)" />
        <circle cx="45" cy="18" r="5.5" fill="#fae5b8" />
        <path d="M0 44 Q22 31 44 41 T64 36 L64 64 L0 64 Z" fill="#2e1e33" />
        <rect x="16" y="38" width="9" height="8" rx="1" fill="#1c1320" />
        <rect x="19" y="40" width="3" height="3.5" fill="#f7ca6e" />
      </svg>
    );
  }

  if (motif === "desk") {
    return variant === "cover" ? (
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="w-full h-full block">
        <rect width="640" height="160" fill="#efe9df" />
        <rect x="52" y="24" width="150" height="114" rx="10" fill="#fffdf8" stroke="#d4c6b4" />
        <circle cx="74" cy="52" r="5" fill="#8b3252" />
        <path d="M88 52 H174" stroke="#7d6e66" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="74" cy="78" r="5" fill="#2f6f4e" />
        <path d="M88 78 H162" stroke="#7d6e66" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="74" cy="104" r="5" fill="none" stroke="#c59643" strokeWidth="2" />
        <path d="M88 104 H150" stroke="#a6988d" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="515" cy="82" r="42" fill="#8b3252" opacity="0.09" />
      </svg>
    ) : (
      <svg viewBox={vb} aria-hidden="true" className="w-full h-full block">
        <rect width="64" height="64" fill="#efe8de" />
        <rect x="14" y="11" width="36" height="42" rx="5" fill="#fffdf9" stroke="#cfc0ae" strokeWidth="1.5" />
        <circle cx="23" cy="23" r="3" fill="#2f6f4e" />
        <path d="M30 23 H42" stroke="#85766c" strokeWidth="2" strokeLinecap="round" />
        <circle cx="23" cy="34" r="3" fill="#8b3252" />
        <path d="M30 34 H42" stroke="#85766c" strokeWidth="2" strokeLinecap="round" />
        <circle cx="23" cy="44" r="2.8" fill="none" stroke="#c59643" strokeWidth="1.6" />
        <path d="M30 44 H39" stroke="#b3a497" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (motif === "horizon") {
    return variant === "cover" ? (
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="w-full h-full block">
        <rect width="640" height="160" fill="#e8ece9" />
        <path d="M0 116 Q160 80 340 100 T640 72 L640 160 L0 160 Z" fill="#b7c6be" />
        <path d="M0 132 Q220 102 440 120 T640 96 L640 160 L0 160 Z" fill="#6f877d" opacity="0.65" />
        <path d="M48 118 L170 92 L280 104 L410 74 L560 82" stroke="#8b3252" strokeWidth="2" fill="none" strokeOpacity="0.65" strokeLinecap="round" />
      </svg>
    ) : (
      <svg viewBox={vb} aria-hidden="true" className="w-full h-full block">
        <rect width="64" height="64" fill="#e6ece8" />
        <path d="M0 44 Q22 30 44 38 T64 28 L64 64 L0 64 Z" fill="#8ca398" />
        <path d="M10 42 L24 31 L37 36 L54 20" stroke="#8b3252" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // Default: botanical garden
  return variant === "cover" ? (
    <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="w-full h-full block">
      <rect width="640" height="160" fill="#ebe7df" />
      <path d="M0 114 Q190 74 390 106 T640 88 L640 160 L0 160 Z" fill="#a8bba7" opacity="0.65" />
      <path d="M0 134 Q250 102 510 126 T640 114 L640 160 L0 160 Z" fill="#6a856b" opacity="0.6" />
      <circle cx="515" cy="46" r="18" fill="#f7e8ca" opacity="0.85" />
    </svg>
  ) : (
    <svg viewBox={vb} aria-hidden="true" className="w-full h-full block">
      <rect width="64" height="64" fill="#ece7de" />
      <circle cx="44" cy="18" r="6" fill="#f5e3be" />
      <path d="M0 42 Q20 26 42 38 T64 32 L64 64 L0 64 Z" fill="#829e83" />
      <path d="M0 50 Q24 40 48 48 T64 44 L64 64 L0 64 Z" fill="#516c55" />
    </svg>
  );
}

export function WorkspaceArtThumb({
  motif,
  emoji,
  size = 44,
  className = "",
}: {
  motif: WorkspaceMotif;
  emoji?: string | null;
  size?: number;
  className?: string;
}) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-2xl border border-border/70 shadow-xs select-none ${className}`}
    >
      <MotifSvg motif={motif} variant="thumb" />
      {emoji && (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-lg bg-surface/92 text-[11px] shadow-xs ring-1 ring-border/50"
        >
          {emoji}
        </span>
      )}
    </div>
  );
}

export function WorkspaceArtCover({
  motif,
  hidden = false,
  className = "",
}: {
  motif: WorkspaceMotif;
  hidden?: boolean;
  className?: string;
}) {
  if (hidden) return null;
  return (
    <div
      className={`relative w-full h-24 sm:h-28 overflow-hidden rounded-3xl border border-border/65 bg-surface ${className}`}
    >
      <div className="w-full h-full dark:opacity-80">
        <MotifSvg motif={motif} variant="cover" />
      </div>
    </div>
  );
}
