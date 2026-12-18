"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useCloudDraft } from "@/lib/use-cloud-draft";
import { useAccount } from "./AuthBoundary";

const DraftContext = createContext<ReturnType<typeof useCloudDraft> | null>(null);

function notifyFiled() {
  window.dispatchEvent(new Event("august-ledger-changed"));
}

export function CloudDraftProvider({ children }: { children: ReactNode }) {
  const { id } = useAccount();
  const draft = useCloudDraft(id, notifyFiled);
  return <DraftContext.Provider value={draft}>{children}</DraftContext.Provider>;
}

export function useJournalDraft() {
  const draft = useContext(DraftContext);
  if (!draft) throw new Error("The journal draft requires a signed-in account.");
  return draft;
}
