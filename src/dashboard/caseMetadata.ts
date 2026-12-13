import { humanizeEnum } from "../core/derive";
import { AI_HARMS } from "../core/reportForm";
import type { CaseRecord } from "../shared/types";

const asText = (v: unknown) => typeof v === "string" ? v.trim() : "";

/** An explicit null in the latest list clears a value from an older detail. */
export function caseMetadata({ list, detail }: CaseRecord) {
  const externalId = asText(Object.hasOwn(list.raw, "externalId") ? list.externalId : list.externalId ?? detail?.externalId);
  const harm = asText(Object.hasOwn(list.raw, "aiSafetyImpact") ? list.raw.aiSafetyImpact : detail?.aiSafetyImpact);
  const harmLabel = harm && (AI_HARMS.find((item) => item.value === harm)?.label ?? humanizeEnum(harm));
  return { externalId, harm, harmLabel };
}
