import type { IconName } from "@/components/ui/icons";
import type { RadarItem } from "./api";

/** Presentation of document types on the Expiry Radar (icons and lanes only; names come from the API). */
export type Lane = "company" | "qid" | "health" | "passport" | "other";
export function laneOf(item: Pick<RadarItem, "document_type" | "employee_id" | "family_member_id">): Lane {
  if (!item.employee_id && !item.family_member_id) return "company";
  if (item.document_type === "qid") return "qid";
  if (item.document_type === "health-card") return "health";
  if (item.document_type === "passport") return "passport";
  return "other";
}
export function iconOf(type: string): IconName {
  switch (type) {
    case "qid":
      return "id";
    case "health-card":
      return "heart";
    case "cr":
    case "est":
      return "building";
    case "commercial-licence":
      return "stamp";
    case "tax-card":
      return "receipt";
    case "chamber-cert":
      return "flag";
    default:
      return "file";
  }
}
export const LANES: { id: Lane; icon: IconName }[] = [
  { id: "company", icon: "building" },
  { id: "qid", icon: "id" },
  { id: "health", icon: "heart" },
  { id: "passport", icon: "file" },
  { id: "other", icon: "file" },
];
