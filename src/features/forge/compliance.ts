import type { Rights } from "./schemas";

// The checklist shown before production and enforced again by the forge-produce task. References
// are never production footage; an asset of unknown origin blocks the render. Nothing here hides
// where footage comes from: originality comes from the script, the narration and the editing.

export const USABLE_RIGHTS: readonly Rights[] = ["owned", "licensed", "ai_generated"];

export type ComplianceItem = {
  id:
    | "script_approved"
    | "narration_ready"
    | "footage_present"
    | "rights_cleared"
    | "music_licensed"
    | "no_reference_footage";
  ok: boolean;
  // a blocking item stops the render; the others are advice
  blocking: boolean;
};

export function complianceChecklist(input: {
  scriptApproved: boolean;
  narrationReady: boolean;
  assets: readonly { kind: string; rights: Rights; storageKey?: string | null }[];
  referenceKeys: readonly string[];
  musicRights: Rights | null;
}): ComplianceItem[] {
  const videos = input.assets.filter((asset) => asset.kind === "video");
  const referenceKeys = new Set(input.referenceKeys);
  return [
    { id: "script_approved", ok: input.scriptApproved, blocking: true },
    { id: "narration_ready", ok: input.narrationReady, blocking: true },
    { id: "footage_present", ok: videos.length > 0, blocking: true },
    {
      id: "rights_cleared",
      ok: videos.every((asset) => USABLE_RIGHTS.includes(asset.rights)),
      blocking: true,
    },
    {
      id: "no_reference_footage",
      ok: videos.every((asset) => !asset.storageKey || !referenceKeys.has(asset.storageKey)),
      blocking: true,
    },
    {
      id: "music_licensed",
      ok: input.musicRights === null || USABLE_RIGHTS.includes(input.musicRights),
      blocking: true,
    },
  ];
}

export function canProduce(items: readonly ComplianceItem[]): boolean {
  return items.every((item) => item.ok || !item.blocking);
}
