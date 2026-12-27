"use client";

import {
  BookOpen,
  Briefcase,
  Command,
  Dumbbell,
  Film,
  FlaskConical,
  Layers,
  TrendingUp,
} from "lucide-react";
import { inferActivityWorkflow, type ActivityWorkflowHint } from "@/lib/work";

export function WorkspaceIcon({
  activity,
  icon,
  size = 16,
  className = "",
}: {
  activity: ActivityWorkflowHint;
  icon?: string;
  size?: number;
  className?: string;
}) {
  if (icon?.trim()) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center leading-none shrink-0 ${className}`}
        style={{ fontSize: `${Math.max(14, size)}px` }}
      >
        {icon.trim()}
      </span>
    );
  }
  const cls = `shrink-0 ${className}`;
  switch (inferActivityWorkflow(activity)) {
    case "Software":
      return <Command size={size} className={cls} aria-hidden="true" />;
    case "Career":
      return <Briefcase size={size} className={cls} aria-hidden="true" />;
    case "Markets":
      return <TrendingUp size={size} className={cls} aria-hidden="true" />;
    case "Competition":
      return <FlaskConical size={size} className={cls} aria-hidden="true" />;
    case "Learning":
      return <BookOpen size={size} className={cls} aria-hidden="true" />;
    case "Movies":
      return <Film size={size} className={cls} aria-hidden="true" />;
    case "Fitness":
      return <Dumbbell size={size} className={cls} aria-hidden="true" />;
    default:
      return <Layers size={size} className={cls} aria-hidden="true" />;
  }
}
