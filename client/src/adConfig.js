// ── Google AdSense configuration ──────────────────────────────────────────────
// 1. Sign up at https://adsense.google.com and add tallyon.io
// 2. Replace the values below with your real IDs from the AdSense dashboard
// 3. Ads only activate when AD_CLIENT no longer contains "REPLACE"

export const AD_CLIENT = "ca-pub-9132242590635281";

export const AD_SLOTS = {
  // Persistent sticky ads (Krillion-style)
  bottomBanner: "REPLACE_WITH_SLOT_ID",  // mobile: fixed bottom bar
  sideLeft:     "REPLACE_WITH_SLOT_ID",  // desktop: fixed left side rectangle
  sideRight:    "REPLACE_WITH_SLOT_ID",  // desktop: fixed right side rectangle
};

const hasRealSlots = Object.values(AD_SLOTS).some((s) => !s.includes("REPLACE"));
export const ADS_ENABLED = !AD_CLIENT.includes("REPLACE") && hasRealSlots;
