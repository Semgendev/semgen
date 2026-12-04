// The subscription plans (docs/DECISIONS.md D21). Subscriptions are not sold yet: every account
// is on "free" until payments are wired (ROADMAP, step 3).

export const PLAN_IDS = ["free", "starter", "pro", "business"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

// Export options reserved to some plans. Free exports carry a small SemGen logo.
export type PlanFeature = "4k" | "60fps" | "no-watermark";

const FEATURES: Record<PlanId, readonly PlanFeature[]> = {
  free: [],
  starter: ["no-watermark"],
  pro: ["no-watermark"],
  business: ["4k", "60fps", "no-watermark"],
};

export function planAllows(plan: PlanId, feature: PlanFeature): boolean {
  return FEATURES[plan].includes(feature);
}
