"use client";

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Globe2,
  Home,
  Plus,
  Search,
  Settings,
  Sparkles,
} from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AndroidDownload } from "@/components/AndroidDownload";
import { CalendarControl } from "@/components/CalendarConnection";
import { openGlobalCapture } from "@/components/FloatingCapture";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

const primaryNavItems = [
  {
    name: "Home",
    href: "/",
    icon: Home,
    matches: (p: string) => p === "/",
  },
  {
    name: "My World",
    href: "/world",
    icon: Globe2,
    matches: (p: string) =>
      p === "/world" || p.startsWith("/activities") || p.startsWith("/universe"),
  },
  {
    name: "Memories",
    href: "/memories",
    icon: Sparkles,
    matches: (p: string) =>
      p === "/memories" ||
      p.startsWith("/journal") ||
      p.startsWith("/discover") ||
      p.startsWith("/clusters"),
  },
  {
    name: "Journey",
    href: "/journey",
    icon: Compass,
    matches: (p: string) =>
      p === "/journey" || p.startsWith("/history") || p.startsWith("/digest"),
  },
];

const secondaryNavItems = [
  {
    name: "Tasks & reminders",
    href: "/tasks",
    icon: CheckCircle2,
    matches: (p: string) => p.startsWith("/tasks"),
  },
  {
    name: "Search",
    href: "/search",
    icon: Search,
    matches: (p: string) => p.startsWith("/search"),
  },
  {
    name: "Settings",
    href: "/settings",
    icon: Settings,
    matches: (p: string) => p.startsWith("/settings"),
  },
];

const DEFAULT_WIDTH = 240;
const MIN_WIDTH = 188;
const COLLAPSE_THRESHOLD = 110;

function subscribePreferences(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}
function readOpen() {
  try {
    return localStorage.getItem("august-sidebar-open") !== "false";
  } catch {
    return true;
  }
}
function readWidth() {
  try {
    const value = Number(localStorage.getItem("august-sidebar-width"));
    return value >= MIN_WIDTH && value <= 560 ? value : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
}

export function Sidebar() {
  const pathname = usePathname();
  const [questions, setQuestions] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function refreshQuestions() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/universe?badge=1", { signal: controller.signal });
        if (response.ok) setQuestions((await response.json()).count);
      } catch {}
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

  const storedOpen = useSyncExternalStore(subscribePreferences, readOpen, () => true);
  const storedWidth = useSyncExternalStore(subscribePreferences, readWidth, () => DEFAULT_WIDTH);
  const [openOverride, setIsOpen] = useState<boolean | null>(null);
  const isOpen = openOverride ?? storedOpen;
  const [widthOverride, setWidth] = useState<number | null>(null);
  const width = widthOverride ?? storedWidth;
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [handleVisible, setHandleVisible] = useState(true);
  const handleButtonRef = useRef<HTMLButtonElement>(null);
  const hideHandleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastValidWidthRef = useRef(DEFAULT_WIDTH);

  const revealHandle = useCallback(() => {
    if (!isOpen) return;
    setHandleVisible(true);
    if (hideHandleTimerRef.current) clearTimeout(hideHandleTimerRef.current);
    hideHandleTimerRef.current = setTimeout(() => {
      if (document.activeElement !== handleButtonRef.current) {
        setHandleVisible(false);
      }
    }, 5000);
  }, [isOpen]);

  useEffect(() => {
    if (hideHandleTimerRef.current) clearTimeout(hideHandleTimerRef.current);
    if (!isOpen) return;
    hideHandleTimerRef.current = setTimeout(() => {
      if (document.activeElement !== handleButtonRef.current) {
        setHandleVisible(false);
      }
    }, 5000);
    return () => {
      if (hideHandleTimerRef.current) clearTimeout(hideHandleTimerRef.current);
    };
  }, [isOpen]);

  const toggleSidebar = useCallback(() => {
    const next = !(openOverride ?? readOpen());
    setIsOpen(next);
    if (next) setHandleVisible(true);
    try {
      localStorage.setItem("august-sidebar-open", next ? "true" : "false");
    } catch {}
  }, [openOverride]);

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

  const handleDragStart = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    let hasMoved = false;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (Math.abs(moveEvent.clientX - startX) > 3) {
        hasMoved = true;
        setIsDragging(true);
      }
      if (!hasMoved) return;
      const currentX = moveEvent.clientX;
      if (currentX < COLLAPSE_THRESHOLD) {
        setIsOpen(false);
      } else {
        const maxW = Math.min(560, Math.floor(window.innerWidth * 0.55));
        const clamped = Math.max(MIN_WIDTH, Math.min(maxW, currentX));
        setIsOpen(true);
        setHandleVisible(true);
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
        setHandleVisible(true);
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

  const handleDoubleClick = () => {
    if (!isOpen) {
      return;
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

  const primaryLabel = (item: (typeof primaryNavItems)[number]) =>
    item.href === "/world" && questions ? `${item.name} (${questions})` : item.name;

  return (
    <>
      {/* MOBILE TOP BAR (< md) */}
      <div className="z-20 w-full shrink-0 bg-sidebar border-b border-border px-4 py-3 text-foreground md:hidden flex items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-baseline gap-2 group">
          <span className="text-2xl font-serif font-medium italic text-foreground tracking-tight group-hover:text-accent transition-colors">
            August
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          <Link
            href="/tasks"
            aria-label="Tasks and reminders"
            className={cn(
              "rounded-xl p-2 transition-colors",
              pathname.startsWith("/tasks") ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:text-foreground",
            )}
          >
            <CheckCircle2 size={18} />
          </Link>
          <Link
            href="/search"
            aria-label="Search"
            className={cn(
              "rounded-xl p-2 transition-colors",
              pathname.startsWith("/search") ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:text-foreground",
            )}
          >
            <Search size={18} />
          </Link>
          <Link
            href="/settings"
            aria-label="Settings"
            className={cn(
              "rounded-xl p-2 transition-colors",
              pathname.startsWith("/settings") ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:text-foreground",
            )}
          >
            <Settings size={18} />
          </Link>
          <ThemeToggle compact />
        </div>
      </div>

      {/* MOBILE BOTTOM NAVIGATION: Home | My World | + | Memories | Journey */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-sidebar/95 backdrop-blur-md border-t border-border px-2 py-2 flex items-center justify-around"
      >
        {primaryNavItems.slice(0, 2).map((item) => {
          const isActive = item.matches(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[11px] font-medium min-w-[60px]",
                isActive ? "text-accent font-semibold" : "text-muted",
              )}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </Link>
          );
        })}

        <button
          ref={handleButtonRef}
          type="button"
          onFocus={revealHandle}
          onClick={openGlobalCapture}
          aria-label="Quick capture"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white dark:text-background shadow-md active:scale-95 transition-transform cursor-pointer"
        >
          <Plus size={22} />
        </button>

        {primaryNavItems.slice(2, 4).map((item) => {
          const isActive = item.matches(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[11px] font-medium min-w-[60px]",
                isActive ? "text-accent font-semibold" : "text-muted",
              )}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* DESKTOP COMPACT SIDEBAR (md+) */}
      <div
        className={cn(
          "relative shrink-0 hidden md:flex md:h-dvh md:sticky md:top-0 z-30",
          isDragging ? "select-none transition-none" : "transition-[width] duration-200 ease-out",
        )}
        style={{ width: isOpen ? `${width}px` : 0 }}
      >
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
            onMouseEnter={revealHandle}
            onMouseMove={revealHandle}
            onFocusCapture={revealHandle}
            onClickCapture={revealHandle}
            className="w-full h-full bg-sidebar border-r border-border flex flex-col p-4 text-foreground overflow-y-auto overflow-x-hidden"
          >
            {/* Brand Header */}
            <div className="mb-5 flex items-center justify-between px-3 mt-2">
              <Link href="/" className="inline-block group">
                <p className="text-[28px] font-serif font-medium italic text-foreground tracking-tight group-hover:text-accent transition-colors">
                  August
                </p>
              </Link>
            </div>

            {/* Prominent Capture Action */}
            <div className="mb-6 px-1">
              <button
                type="button"
                onClick={openGlobalCapture}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-white dark:text-background shadow-xs hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
              >
                <Plus size={17} />
                <span>Capture</span>
              </button>
            </div>

            {/* Primary Navigation: Home, My World, Memories, Journey */}
            <nav className="flex-1 space-y-6" aria-label="Main navigation">
              <div className="space-y-1">
                {primaryNavItems.map((item) => {
                  const isActive = item.matches(pathname);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-150 text-[15px] font-medium",
                        isActive
                          ? "bg-[var(--accent-soft)] text-accent font-semibold"
                          : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]",
                      )}
                    >
                      <Icon size={19} className={cn("shrink-0", isActive ? "text-accent" : "text-muted")} />
                      <span className="truncate">{primaryLabel(item)}</span>
                    </Link>
                  );
                })}
              </div>

              {/* Secondary Navigation: Tasks & reminders, Search, Settings */}
              <div className="space-y-1 pt-2 border-t border-border/60">
                {secondaryNavItems.map((item) => {
                  const isActive = item.matches(pathname);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 px-3.5 py-2 rounded-xl transition-all duration-150 text-sm font-medium",
                        isActive
                          ? "bg-[var(--accent-soft)] text-accent font-semibold"
                          : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]",
                      )}
                    >
                      <Icon size={17} className={cn("shrink-0", isActive ? "text-accent" : "text-muted")} />
                      <span className="truncate">{item.name}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>

            {/* Compact Footer Controls */}
            <div className="mt-auto px-1 pt-4 space-y-3 border-t border-border/70">
              <ThemeToggle />
              <CalendarControl />
              <AndroidDownload compact />
              <div className="flex items-center justify-between text-xs text-muted/80 px-1 pt-0.5">
                <Link href="/journal" className="inline-flex items-center gap-1.5 hover:text-accent">
                  <BookOpen size={12} /> Journal
                </Link>
                <span className="font-mono text-[11px] bg-[var(--surface-subtle)] px-1.5 py-0.5 rounded text-muted">
                  Ctrl+J
                </span>
              </div>
            </div>
          </aside>
        </div>

        {/* RESIZER HANDLE */}
        <div
          onMouseEnter={() => {
            setIsHovered(true);
            revealHandle();
          }}
          onMouseMove={revealHandle}
          onMouseLeave={() => setIsHovered(false)}
          onMouseDown={handleDragStart}
          onDoubleClick={handleDoubleClick}
          className={cn(
            "absolute top-0 bottom-0 z-40 flex items-start select-none cursor-col-resize",
            isOpen ? "right-0 translate-x-1/2 w-4 justify-center" : "left-0 w-2 justify-start",
          )}
          title={isOpen ? "Drag to resize or collapse · Double-click to reset" : "Drag right to open sidebar"}
        >
          <div
            className={cn(
              "absolute top-0 bottom-0 transition-all duration-150 pointer-events-none",
              isOpen ? "left-1/2 -translate-x-1/2" : "left-0",
              isDragging || isHovered
                ? "w-[2.5px] bg-accent opacity-100"
                : isOpen
                  ? "w-[2.5px] bg-transparent opacity-0"
                  : "w-[2.5px] bg-border opacity-70",
            )}
          />
          {isOpen && (
            <button
              type="button"
              onMouseEnter={revealHandle}
              onMouseMove={revealHandle}
              onClick={(e) => {
                e.stopPropagation();
                toggleSidebar();
              }}
              title="Collapse Sidebar (Ctrl + B)"
              aria-label="Collapse Sidebar"
              aria-expanded={isOpen}
              aria-hidden={!handleVisible}
              tabIndex={handleVisible ? 0 : -1}
              className={cn(
                "mt-7 relative z-50 flex items-center justify-center rounded-md border border-border bg-surface text-foreground shadow-sm transition-[opacity,transform] duration-300 ease-in-out cursor-pointer hover:scale-105 active:scale-95",
                "w-6 h-7",
                handleVisible ? "translate-x-0 opacity-100" : "translate-x-1 opacity-0 pointer-events-none",
              )}
            >
              <span className="w-[2px] h-3.5 bg-foreground/80 rounded-full" />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
