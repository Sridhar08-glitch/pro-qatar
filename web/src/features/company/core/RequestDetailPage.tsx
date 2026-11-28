"use client";
import { RequestDetail } from "./RequestDetail";

export function RequestDetailPage({ reference }: { reference: string }) {
  return <RequestDetail reference={reference} />;
}
