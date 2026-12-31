"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useCloudDraft } from "@/lib/use-cloud-draft";
import { useAccount } from "./AuthBoundary";

const DraftContext = createContext<ReturnType<typeof useCloudDraft> | null>(null);

function notifyFiled() {
  window.dispatchEvent(new Event("august-ledger-changed"));
  window.dispatchEvent(new Event("universe-updated"));
}

export function CloudDraftProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/capture") {
    return <>{children}</>;
  }
  return <CloudDraftProviderInner pathname={pathname}>{children}</CloudDraftProviderInner>;
}

function CloudDraftProviderInner({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const { id } = useAccount();
  const draft = useCloudDraft(id, notifyFiled);
  const prevPathRef = useRef<string | null>(null);
  const latestDraftRef = useRef(draft);
  useEffect(() => {
    latestDraftRef.current = draft;
  }, [draft]);

  // Automatically organize finalized journal writing when leaving /journal via ordinary app navigation.
  // Drafts stay safely preserved while typing; partial 1-word fragments wait until complete.
  useEffect(() => {
    const prev = prevPathRef.current;
    prevPathRef.current = pathname;
    if (prev !== "/journal" || pathname === "/journal") return;
    const current = latestDraftRef.current;
    const text = current.view.content.trim();
    if (
      !current.view.ready ||
      current.view.offline ||
      current.view.conflict ||
      current.view.busy === "organize" ||
      current.view.cloud?.status === "filed" ||
      current.view.cloud?.status === "organizing" ||
      text.length < 8
    ) {
      return;
    }
    void current.organizeNow();
  }, [pathname]);

  return <DraftContext.Provider value={draft}>{children}</DraftContext.Provider>;
}

export function useJournalDraft() {
  const draft = useContext(DraftContext);
  if (!draft) throw new Error("The journal draft requires a signed-in account.");
  return draft;
}
