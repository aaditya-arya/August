"use client";

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Home,
  Network,
  CalendarDays,
  Folders,
  CheckCircle2,
  BookOpen,
  Sparkles,
  Clock,
  Search,
  Settings,
} from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AndroidDownload } from "@/components/AndroidDownload";
import { CalendarControl } from "@/components/CalendarConnection";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

const navItems = [
  { name: "Home", href: "/", icon: Home },
  { name: "Activities", href: "/activities", icon: Activity },
  { name: "Journal", href: "/journal", icon: CalendarDays },
  { name: "Universe", href: "/universe", icon: Network },
  { name: "Tasks", href: "/tasks", icon: CheckCircle2 },
  { name: "Discover", href: "/discover", icon: Sparkles },
  { name: "History", href: "/history", icon: Clock },
  { name: "Sunday Review", href: "/digest", icon: BookOpen },
  { name: "Search", href: "/search", icon: Search },
  { name: "Clusters", href: "/clusters", icon: Folders },
  { name: "Settings", href: "/settings", icon: Settings },
];

const DEFAULT_WIDTH = 224;
const MIN_WIDTH = 180;
const COLLAPSE_THRESHOLD = 110;

function subscribePreferences(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}
function readOpen() { try { return localStorage.getItem("august-sidebar-open") !== "false"; } catch { return true; } }
function readWidth() {
  try { const value = Number(localStorage.getItem("august-sidebar-width")); return value >= MIN_WIDTH && value <= 600 ? value : DEFAULT_WIDTH; } catch { return DEFAULT_WIDTH; }
}

export function Sidebar() {
  const pathname = usePathname();
  const [questions, setQuestions] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function refreshQuestions() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/universe?badge=1", {signal: controller.signal});
        if (response.ok) setQuestions((await response.json()).count);
      } catch { /* The badge never blocks navigation or writing. */ }
    }
    void refreshQuestions();
    const timer = setInterval(refreshQuestions, 60000);
    document.addEventListener("visibilitychange", refreshQuestions);
    window.addEventListener("universe-updated", refreshQuestions);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshQuestions);
      window.removeEventListener("universe-updated", refreshQuestions);
    };
  }, [pathname]);
  const label = (item: typeof navItems[number]) => item.href === "/universe" && questions ? item.name + " (" + questions + ")" : item.name;

  // Sidebar Open / Width States
  const storedOpen = useSyncExternalStore(subscribePreferences, readOpen, () => true);
  const storedWidth = useSyncExternalStore(subscribePreferences, readWidth, () => DEFAULT_WIDTH);
  const [openOverride, setIsOpen] = useState<boolean | null>(null);
  const isOpen = openOverride ?? storedOpen;
  const [widthOverride, setWidth] = useState<number | null>(null);
  const width = widthOverride ?? storedWidth;
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const lastValidWidthRef = useRef(DEFAULT_WIDTH);

  // Toggle function with persistence
  const toggleSidebar = useCallback(() => {
    setIsOpen((prev) => {
      const next = !(prev ?? readOpen());
      try {
        localStorage.setItem("august-sidebar-open", next ? "true" : "false");
      } catch {}
      return next;
    });
  }, []);

  // Keyboard shortcut: Ctrl + B / Cmd + B
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar]);

  // Mouse drag handler for resizing and collapsing/expanding
  const handleDragStart = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Left click only
    e.preventDefault();

    const startX = e.clientX;
    let hasMoved = false;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      if (Math.abs(deltaX) > 3) {
        hasMoved = true;
        setIsDragging(true);
      }

      if (!hasMoved) return;

      const currentX = moveEvent.clientX;
      if (currentX < COLLAPSE_THRESHOLD) {
        // Dragged close to left edge: show collapsed
        setIsOpen(false);
      } else {
        const maxW = Math.min(560, Math.floor(window.innerWidth * 0.55));
        const clamped = Math.max(MIN_WIDTH, Math.min(maxW, currentX));
        setIsOpen(true);
        setWidth(clamped);
        lastValidWidthRef.current = clamped;
      }
    };

    const onMouseUp = (upEvent: MouseEvent) => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setIsDragging(false);
      document.body.style.removeProperty("cursor");
      document.body.classList.remove("select-none");

      if (!hasMoved) {
        // Clicked without dragging: toggle sidebar
        toggleSidebar();
        return;
      }

      const finalX = upEvent.clientX;
      if (finalX < COLLAPSE_THRESHOLD) {
        setIsOpen(false);
        try {
          localStorage.setItem("august-sidebar-open", "false");
        } catch {}
      } else {
        const maxW = Math.min(560, Math.floor(window.innerWidth * 0.55));
        const clamped = Math.max(MIN_WIDTH, Math.min(maxW, finalX));
        setIsOpen(true);
        setWidth(clamped);
        try {
          localStorage.setItem("august-sidebar-open", "true");
          localStorage.setItem("august-sidebar-width", clamped.toString());
        } catch {}
      }
    };

    document.body.style.cursor = "col-resize";
    document.body.classList.add("select-none");
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  // Double click resets width to default or toggles
  const handleDoubleClick = () => {
    if (!isOpen) {
      setIsOpen(true);
      setWidth(DEFAULT_WIDTH);
    } else if (Math.abs(width - DEFAULT_WIDTH) > 10) {
      setWidth(DEFAULT_WIDTH);
      lastValidWidthRef.current = DEFAULT_WIDTH;
      try {
        localStorage.setItem("august-sidebar-width", DEFAULT_WIDTH.toString());
      } catch {}
    } else {
      toggleSidebar();
    }
  };

  return (
    <>
      {/* MOBILE TOP/BOTTOM NAVIGATION BAR (< md) */}
      <div className="z-20 w-full shrink-0 bg-sidebar border-b border-border p-3 text-foreground md:hidden flex flex-col">
        <div className="flex items-center justify-between gap-4 px-3 mb-3">
          <Link href="/" className="inline-block group">
            <h1 className="text-[24px] font-serif font-medium italic text-foreground tracking-tight flex items-center gap-2 group-hover:text-accent transition-colors">
              August
            </h1>
            <p className="text-[9px] font-sans text-muted uppercase tracking-[.16em]">
              Life Ledger & Mirror
            </p>
          </Link>
          <div className="flex items-center gap-2">
            <AndroidDownload iconOnly />
            <CalendarControl compact />
            <ThemeToggle compact />
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto pb-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 px-2.5 py-2 rounded-xl transition-all duration-200 text-[10px] font-medium text-center shrink-0 min-w-[64px]",
                  isActive
                    ? "bg-accent/10 text-accent font-semibold"
                    : "text-muted hover:text-foreground hover:bg-rose-500/5"
                )}
              >
                <Icon size={16} className={cn("shrink-0", isActive ? "text-accent" : "text-muted")} />
                {label(item)}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* DESKTOP RESIZABLE SIDEBAR CONTAINER (md and above) */}
      <div
        className={cn(
          "relative shrink-0 hidden md:flex md:h-dvh md:sticky md:top-0 z-30",
          isDragging ? "select-none transition-none" : "transition-[width] duration-200 ease-out"
        )}
        style={{ width: isOpen ? `${width}px` : 0 }}
      >
        {/* Inner Sidebar Content */}
        <div
          className="h-full overflow-hidden flex flex-col"
          style={{
            width: `${width}px`,
            opacity: isOpen ? 1 : 0,
            pointerEvents: isOpen ? "auto" : "none",
            visibility: isOpen ? "visible" : "hidden",
            transition: isDragging ? "none" : "opacity 160ms ease-out",
          }}
        >
          <aside
            id="app-sidebar"
            aria-hidden={!isOpen}
            className="w-full h-full bg-sidebar border-r border-border flex flex-col p-4 text-foreground overflow-y-auto overflow-x-hidden"
          >
            {/* Brand Header */}
            <div className="mb-8 flex items-center justify-between gap-4 px-3 mt-3">
              <Link href="/" className="inline-block group">
                <p className="text-[28px] font-serif font-medium italic text-foreground tracking-tight flex items-center gap-2 group-hover:text-accent transition-colors">
                  August
                </p>
              </Link>
            </div>

            {/* Navigation Items */}
            <nav className="flex-1 space-y-1.5" aria-label="Main navigation">
              {navItems.map((item) => {
                const isActive = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/");
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 text-sm font-medium",
                      isActive
                        ? "bg-accent/10 text-accent font-semibold"
                        : "text-muted hover:text-foreground hover:bg-rose-500/5"
                    )}
                  >
                    <Icon size={18} className={cn("shrink-0 transition-colors", isActive ? "text-accent" : "text-muted")} />
                    <span className="truncate">{label(item)}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Google Calendar Integration & Footer */}
            <div className="mt-auto px-1 py-3">
              <div className="mb-4"><AndroidDownload compact /></div>
              <div className="mb-4">
                <ThemeToggle />
              </div>

              <div className="mb-3"><CalendarControl /></div>

              <div className="h-px w-full bg-border mb-3" />
              <div className="flex items-center justify-between text-[10px] text-muted px-1">
                <span>August · Life Ledger</span>
                <span className="font-mono text-[9px] bg-border/40 px-1.5 py-0.5 rounded text-muted">Ctrl+B</span>
              </div>
            </div>
          </aside>
        </div>

        {/* RESIZER SLIDER BAR & TOGGLE HANDLE BUTTON */}
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onMouseDown={handleDragStart}
          onDoubleClick={handleDoubleClick}
          className={cn(
            "absolute top-0 bottom-0 z-40 flex items-start select-none cursor-col-resize",
            isOpen ? "right-0 translate-x-1/2 w-4 justify-center" : "left-0 w-8 justify-start"
          )}
          title="Drag to resize or collapse · Double-click to reset"
        >
          {/* Blue Vertical Line Indicator (from user screenshot) */}
          <div
            className={cn(
              "absolute top-0 bottom-0 transition-all duration-150 pointer-events-none",
              isOpen ? "left-1/2 -translate-x-1/2" : "left-0",
              isDragging || isHovered
                ? "w-[2.5px] bg-blue-600 dark:bg-blue-500 shadow-[0_0_8px_rgba(37,99,235,0.45)] opacity-100"
                : isOpen
                ? "w-[2.5px] bg-transparent opacity-0"
                : "w-[2.5px] bg-border opacity-70"
            )}
          />

          {/* Toggle Button Handle (matches user screenshot pill with vertical bar icon) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSidebar();
            }}
            title={isOpen ? "Collapse Sidebar (Ctrl + B)" : "Expand Sidebar (Ctrl + B)"}
            aria-label={isOpen ? "Collapse Sidebar" : "Expand Sidebar"}
            aria-expanded={isOpen}
            className={cn(
              "mt-7 relative z-50 flex items-center justify-center rounded-md border-2 border-black dark:border-zinc-200 bg-white dark:bg-[#1d1e20] text-zinc-900 dark:text-zinc-100 shadow-sm transition-all duration-150 cursor-pointer hover:scale-105 active:scale-95 hover:shadow-md",
              "w-6 h-7",
              isOpen ? "translate-x-0" : "ml-2.5"
            )}
          >
            {/* The vertical bar glyph inside the rounded rectangle */}
            <span className="w-[2px] h-3.5 bg-zinc-900 dark:bg-zinc-100 rounded-full" />
          </button>
        </div>
      </div>
    </>
  );
}
