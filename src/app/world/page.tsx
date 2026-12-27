"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ActivitiesPage from "@/app/activities/page";
import UniversePage from "@/app/universe/page";

function WorldContent() {
  const params = useSearchParams();
  if (params.get("tab") === "universe") {
    return <UniversePage />;
  }
  return <ActivitiesPage initialCreating={params.get("new") === "1"} />;
}

export default function WorldPage() {
  return (
    <Suspense fallback={null}>
      <WorldContent />
    </Suspense>
  );
}
