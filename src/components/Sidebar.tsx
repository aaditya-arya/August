"use client";

import { useState, useEffect, useRef, useCallback, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Globe2,
  Home,
  Layers,
  LogOut,
  Plus,
  Search,
  Settings,
  Sparkles,
  Telescope,
} from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AndroidDownload } from "@/components/AndroidDownload";
import { CalendarControl } from "@/components/CalendarConnection";
import { openGlobalCapture } from "@/components/FloatingCapture";
import { WorkspaceIcon } from "@/components/WorkspaceIcon";
import { useAccount, useSignOut } from "@/components/AuthBoundary";
import { useActivities } from "@/lib/use-activity-hub";
import {
  formatWorkspaceDisplayTitle,
  resolveWorkspaceIdentityMap,
} from "@/lib/workspace-identity";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

const coreNavItems = [
  {
    name: "Home",
    href: "/",
    icon: Home,
    matches: (p: string) => p === "/",
  },
  {
    name: "Journal",
    href: "/journal",
    icon: BookOpen,
    matches: (p: string) => p === "/journal",
  },
  {
    name: "My World",
    href: "/world",
    icon: Globe2,
    matches: (p: string) => p === "/world" || p === "/activities",
  },
  {
    name: "Journey",
    href: "/journey",
    icon: Compass,
    matches: (p: string) => p === "/journey" || p.startsWith("/digest"),
  },
];

const mobileNavItems = [
  { name: "Home", href: "/", icon: Home, matches: (p: string) => p === "/" },
  {
    name: "Journal",
    href: "/journal",
    icon: BookOpen,
    matches: (p: string) => p === "/journal" || p.startsWith("/memories"),
  },
  {
    name: "My World",
    href: "/world",
    icon: Globe2,
    matches: (p: string) => p === "/world" || p.startsWith("/activities") || p.startsWith("/universe"),
  },
  {
    name: "Journey",
    href: "/journey",
    icon: Compass,
    matches: (p: string) => p === "/journey" || p.startsWith("/history") || p.startsWith("/digest"),
  },
];

const exploreNavItems = [
  {
    name: "Universe",
    href: "/universe",
    icon: Layers,
    matches: (p: string) => p.startsWith("/universe"),
  },
  {
    name: "Discover",
    href: "/discover",
    icon: Telescope,
    matches: (p: string) => p.startsWith("/discover"),
  },
  {
    name: "Activity history",
    href: "/history",
    icon: Clock,
    matches: (p: string) => p.startsWith("/history"),
  },
];

const DEFAULT_WIDTH = 252;
const MIN_WIDTH = 196;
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
  if (pathname === "/capture") return null;
  return <SidebarInner pathname={pathname} />;
}

function SidebarInner({ pathname }: { pathname: string }) {
  const account = useAccount();
  const { signOut, busy: signingOut } = useSignOut();
  const [questions, setQuestions] = useState(0);
  const { activities } = useActivities(false);
  const identityMap = useMemo(() => resolveWorkspaceIdentityMap(activities), [activities]);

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

  // Pinned workspaces (or top active workspaces if none pinned yet) for 1-click jump from any page
  const { pinnedWorkspaces, personalWorkspaces, usingAutoPinned } = useMemo(() => {
    const active = activities
      .filter(
        (a) =>
          a.lifecycle !== "archived" &&
          a.lifecycle !== "concluded" &&
          a.lifecycle !== "paused",
      )
      .sort((a, b) => {
        if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned);
        const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
        const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return b.relevanceScore - a.relevanceScore || b.lastInvolvedAt.localeCompare(a.lastInvolvedAt);
      });

    const explicitlyPinned = active.filter((a) => a.pinned);
    const eligibleCore = active.filter(
      (a) =>
        a.eligibility.eligible &&
        a.eligibility.tier !== "finite_task" &&
        !a.hiddenFromHome,
    );
    const pinnedList = explicitlyPinned.length > 0 ? explicitlyPinned.slice(0, 8) : eligibleCore.slice(0, 6);
    const pinnedIds = new Set(pinnedList.map((a) => a.id));

    const personalList = active
      .filter(
        (a) =>
          !pinnedIds.has(a.id) &&
          !a.hiddenFromHome &&
          (a.nature === "interest" || a.nature === "research" || a.lifecycle === "exploring"),
      )
      .slice(0, 4);

    return {
      pinnedWorkspaces: pinnedList,
      personalWorkspaces: personalList,
      usingAutoPinned: explicitlyPinned.length === 0,
    };
  }, [activities]);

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
    if (!isOpen) return;
    if (Math.abs(width - DEFAULT_WIDTH) > 10) {
      setWidth(DEFAULT_WIDTH);
      lastValidWidthRef.current = DEFAULT_WIDTH;
      try {
        localStorage.setItem("august-sidebar-width", DEFAULT_WIDTH.toString());
      } catch {}
    } else {
      toggleSidebar();
    }
  };

  const decodedPath = (() => {
    try {
      return decodeURIComponent(pathname);
    } catch {
      return pathname;
    }
  })();

  return (
    <>
      {/* MOBILE TOP BAR (< md) — hidden on Home where the August wordmark & bell live directly on the valley panorama */}
      {pathname !== "/" && (
        <div className="z-20 w-full shrink-0 bg-background/95 backdrop-blur-md border-b border-border/70 px-4 py-2.5 text-foreground md:hidden flex items-center justify-between gap-3">
          <Link href="/" className="min-h-[44px] inline-flex items-center gap-2 group">
            <span className="text-2xl font-serif font-medium italic text-foreground tracking-tight group-hover:text-accent transition-colors">
              August
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <Link
              href="/search"
              aria-label="Search"
              className={cn(
                "min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl transition-colors",
                pathname.startsWith("/search") ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:text-foreground",
              )}
            >
              <Search size={19} />
            </Link>
            <Link
              href="/settings"
              aria-label="Settings"
              className={cn(
                "min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl transition-colors",
                pathname.startsWith("/settings") ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:text-foreground",
              )}
            >
              <Settings size={19} />
            </Link>
            <ThemeToggle compact />
          </div>
        </div>
      )}

      {/* MOBILE BOTTOM NAVIGATION: Home | Journal | + | My World | Journey */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-sidebar/95 backdrop-blur-md border-t border-border px-2 pt-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom))] flex items-center justify-around"
      >
        {mobileNavItems.slice(0, 2).map((item) => {
          const isActive = item.matches(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium min-w-[60px] min-h-[44px]",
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

        {mobileNavItems.slice(2, 4).map((item) => {
          const isActive = item.matches(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium min-w-[60px] min-h-[44px]",
                isActive ? "text-accent font-semibold" : "text-muted",
              )}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* DESKTOP PERSONAL OPERATING ENVIRONMENT SIDEBAR (md+) */}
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
            className="w-full h-full bg-sidebar border-r border-border flex flex-col px-3.5 py-4 text-foreground overflow-y-auto overflow-x-hidden"
          >
            {/* Brand Header + Quick Capture */}
            <div className="mb-4 flex items-center justify-between px-2.5 pt-1">
              <Link href="/" className="inline-block group">
                <p className="text-[26px] font-serif font-medium italic text-foreground tracking-tight group-hover:text-accent transition-colors leading-none">
                  August
                </p>
              </Link>
              <button
                type="button"
                onClick={openGlobalCapture}
                title="Quick Capture (Ctrl+J)"
                aria-label="Quick capture"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-accent hover:bg-accent hover:text-white dark:hover:text-background transition-colors cursor-pointer"
              >
                <Plus size={16} />
              </button>
            </div>

            {/* Search bar shortcut */}
            <Link
              href="/search"
              className={cn(
                "mb-4 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors border border-border/70",
                pathname.startsWith("/search")
                  ? "bg-[var(--accent-soft)] text-accent border-accent/30 font-medium"
                  : "bg-[var(--surface-subtle)]/70 text-muted hover:text-foreground hover:border-border",
              )}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search size={14} className="shrink-0" />
                <span>Search</span>
              </span>
              <span className="font-mono text-[10px] opacity-60 shrink-0">Ctrl+J</span>
            </Link>

            {/* Primary Navigation */}
            <nav className="flex-1 space-y-5" aria-label="Main navigation">
              <div className="space-y-0.5">
                {coreNavItems.map((item) => {
                  const isActive = item.matches(pathname);
                  const Icon = item.icon;
                  const label =
                    item.href === "/world" && questions ? `${item.name} (${questions})` : item.name;
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all duration-150 text-[14.5px] font-medium",
                        isActive
                          ? "bg-[var(--accent-soft)] text-accent font-semibold"
                          : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]",
                      )}
                    >
                      <Icon size={17} className={cn("shrink-0", isActive ? "text-accent" : "text-muted")} />
                      <span className="truncate">{label}</span>
                    </Link>
                  );
                })}
              </div>

              {/* PINNED — Direct 1-click Living Workspaces */}
              {pinnedWorkspaces.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between px-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted/80">
                      {usingAutoPinned ? "Workspaces" : "Pinned"}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {pinnedWorkspaces.map((ws) => {
                      const href = `/activities/${encodeURIComponent(ws.id)}`;
                      const isActive = decodedPath === `/activities/${ws.id}`;
                      return (
                        <Link
                          key={ws.id}
                          href={href}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all duration-150 text-[14px]",
                            isActive
                              ? "bg-[var(--accent-soft)] text-accent font-semibold"
                              : "text-foreground/85 hover:text-foreground hover:bg-[var(--surface-subtle)] font-medium",
                          )}
                        >
                          <WorkspaceIcon
                            activity={ws}
                            resolved={identityMap.get(ws.id)}
                            size={15}
                            hideWhenNone
                            className={isActive ? "text-accent" : "text-muted"}
                          />
                          <span className="truncate">{formatWorkspaceDisplayTitle(ws.name)}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* PERSONAL — Interests, Learning & Responsibilities */}
              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted/80">
                  Personal
                </p>
                <div className="space-y-0.5">
                  {personalWorkspaces.map((ws) => {
                    const href = `/activities/${encodeURIComponent(ws.id)}`;
                    const isActive = decodedPath === `/activities/${ws.id}`;
                    return (
                      <Link
                        key={ws.id}
                        href={href}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all duration-150 text-[14px]",
                          isActive
                            ? "bg-[var(--accent-soft)] text-accent font-semibold"
                            : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] font-medium",
                        )}
                      >
                        <WorkspaceIcon
                          activity={ws}
                          resolved={identityMap.get(ws.id)}
                          size={15}
                          hideWhenNone
                          className={isActive ? "text-accent" : "text-muted"}
                        />
                        <span className="truncate">{formatWorkspaceDisplayTitle(ws.name)}</span>
                      </Link>
                    );
                  })}
                  <Link
                    href="/tasks"
                    aria-current={pathname.startsWith("/tasks") ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all duration-150 text-[14px] font-medium",
                      pathname.startsWith("/tasks")
                        ? "bg-[var(--accent-soft)] text-accent font-semibold"
                        : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]",
                    )}
                  >
                    <CheckCircle2 size={15} className="shrink-0" />
                    <span className="truncate">Tasks</span>
                  </Link>
                  <Link
                    href="/memories"
                    aria-current={pathname === "/memories" ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all duration-150 text-[14px] font-medium",
                      pathname === "/memories"
                        ? "bg-[var(--accent-soft)] text-accent font-semibold"
                        : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]",
                    )}
                  >
                    <Sparkles size={15} className="shrink-0" />
                    <span className="truncate">Personal memories</span>
                  </Link>
                </div>
              </div>

              {/* EXPLORE — Universe, Discover, Activity history */}
              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted/80">
                  Explore
                </p>
                <div className="space-y-0.5">
                  {exploreNavItems.map((item) => {
                    const isActive = item.matches(pathname);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.name}
                        href={item.href}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all duration-150 text-[14px] font-medium",
                          isActive
                            ? "bg-[var(--accent-soft)] text-accent font-semibold"
                            : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]",
                        )}
                      >
                        <Icon size={15} className={cn("shrink-0", isActive ? "text-accent" : "text-muted")} />
                        <span className="truncate">{item.name}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </nav>

            {/* Quiet Footer Controls */}
            <div className="mt-5 pt-3.5 space-y-2.5 border-t border-border/70">
              <Link
                href="/settings"
                aria-current={pathname.startsWith("/settings") ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-colors text-[14px] font-medium",
                  pathname.startsWith("/settings")
                    ? "bg-[var(--accent-soft)] text-accent font-semibold"
                    : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]",
                )}
              >
                <Settings size={15} className="shrink-0" />
                <span>Settings</span>
              </Link>
              <ThemeToggle />
              <CalendarControl />
              <AndroidDownload compact />
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-surface/65 px-2.5 py-1.5">
                <span className="truncate text-[11px] text-muted">{account.email || "Signed in"}</span>
                <button
                  type="button"
                  aria-label="Sign out"
                  title="Sign out"
                  disabled={signingOut}
                  onClick={() => void signOut()}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:text-accent hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
                >
                  <LogOut size={13} />
                </button>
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
