// ── Google AdSense configuration ──────────────────────────────────────────────
// 1. Sign up at https://adsense.google.com and add numble.onrender.com
// 2. Replace the values below with your real IDs from the AdSense dashboard
// 3. Ads only activate when AD_CLIENT no longer contains "REPLACE"

export const AD_CLIENT = "ca-pub-REPLACE_WITH_YOUR_PUBLISHER_ID";

export const AD_SLOTS = {
  dailyResults:  "REPLACE_WITH_SLOT_ID",   // shown after daily game results
  finalScreen:   "REPLACE_WITH_SLOT_ID",   // shown after multiplayer game over
  lobby:         "REPLACE_WITH_SLOT_ID",   // shown in lobby while waiting
};

export const ADS_ENABLED = !AD_CLIENT.includes("REPLACE");
