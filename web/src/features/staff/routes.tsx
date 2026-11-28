"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { UpdateEditor } from "./Updates";
import { WorkQueue } from "./WorkQueue";

export function UpdateEditorRoute() {
  const sp = useSearchParams();
  const id = Number(sp.get("id")) || undefined;
  const step = Number(sp.get("step")) || undefined;
  return <UpdateEditor key={id ?? "new"} id={id} startStep={step} />;
}
export function UpdateEditorPage() {
  return (
    <Suspense fallback={null}>
      <UpdateEditorRoute />
    </Suspense>
  );
}
export function WorkQueuePage() {
  return (
    <Suspense fallback={null}>
      <WorkQueue />
    </Suspense>
  );
}
