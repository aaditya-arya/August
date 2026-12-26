"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

const IDENTITY_TONES = [
  "bg-rose-500/14 text-rose-700 dark:text-rose-300",
  "bg-emerald-500/14 text-emerald-700 dark:text-emerald-300",
  "bg-sky-500/14 text-sky-700 dark:text-sky-300",
  "bg-amber-500/14 text-amber-700 dark:text-amber-300",
  "bg-violet-500/14 text-violet-700 dark:text-violet-300",
  "bg-teal-500/14 text-teal-700 dark:text-teal-300",
];

const NAMED_TONES: Record<string, string> = {
  rose: "bg-rose-500/14 text-rose-700 dark:text-rose-300",
  emerald: "bg-emerald-500/14 text-emerald-700 dark:text-emerald-300",
  sky: "bg-sky-500/14 text-sky-700 dark:text-sky-300",
  amber: "bg-amber-500/14 text-amber-700 dark:text-amber-300",
  violet: "bg-violet-500/14 text-violet-700 dark:text-violet-300",
  teal: "bg-teal-500/14 text-teal-700 dark:text-teal-300",
};

export function activityColorClasses(name: string, color?: string): string {
  if (color && NAMED_TONES[color]) return NAMED_TONES[color];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return IDENTITY_TONES[Math.abs(hash) % IDENTITY_TONES.length];
}

export function ActivityBadge({
  name,
  icon,
  color,
  size = "md",
}: {
  name: string;
  icon?: string;
  color?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dims =
    size === "lg"
      ? "h-12 w-12 rounded-2xl text-xl"
      : size === "sm"
        ? "h-8 w-8 rounded-xl text-xs"
        : "h-10 w-10 rounded-xl text-sm";
  const label = icon?.trim() || name.trim().charAt(0).toUpperCase() || "A";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center font-semibold ${dims} ${activityColorClasses(
        name,
        color,
      )}`}
    >
      {label}
    </span>
  );
}

export function SectionHeading({
  id,
  title,
  icon,
  actionHref,
  actionLabel,
  rightSlot,
}: {
  id?: string;
  title: string;
  icon?: React.ReactNode;
  actionHref?: string;
  actionLabel?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2
        id={id}
        className="text-lg md:text-xl font-serif font-medium text-foreground flex items-center gap-2 tracking-tight"
      >
        {icon}
        <span>{title}</span>
      </h2>
      {rightSlot ? (
        rightSlot
      ) : actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="text-sm text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
        >
          {actionLabel} <ArrowRight size={14} />
        </Link>
      ) : null}
    </div>
  );
}
