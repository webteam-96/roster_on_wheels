// District Set Goals - RCC questions are built in for every district (user 2026-11-26): an Auto / Manual question that is
// the SAME as an RCC goal is not offered, and adding a duplicate shows an alert instead of saving.

/** Auto questions (district_citation_activity_master ids) that are the same as an RCC goal - hidden in District Set Goals.
 *  16 Annual Fund / 17 PolioPlus Fund were already hidden (2026-11-18); 2 Member Addition ~ Club membership /
 *  New member sponsorship, 1 Club Website ~ Update website and social media (user 2026-11-26). */
export const RCC_SAME_ACTIVITY: Record<number, string> = {
  16: "Annual Fund contributions",
  17: "PolioPlus Fund contributions",
  2: "Club membership / New member sponsorship",
  1: "Update website and social media",
};

const norm = (s: string) => (s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()
  .split(" ").map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)).join(" ");

/** The RCC goal a question text is the same as (same words, or it contains the whole RCC goal name), else null. */
export function sameRccGoal(text: string, rccTitles: string[]): string | null {
  const t = norm(text);
  if (!t) return null;
  for (const r of rccTitles) {
    const n = norm(r);
    if (!n) continue;
    if (t === n) return r;
    if (n.includes(" ") && ` ${t} `.includes(` ${n} `)) return r;   // e.g. "Service projects done" contains "Service projects"
  }
  return null;
}

/** True when two question texts are the same (ignoring case, spaces, punctuation and plural s). */
export const sameText = (a: string, b: string) => !!norm(a) && norm(a) === norm(b);

/** District Set Goals → Questions (user 2026-11-26): ONE "All Questions" tab for everyone (opens first); the old
 *  "Points for RCC", "Auto Fetch Question" and "Manual Entry Question" tabs are hidden - not removed. false = back to
 *  the three tabs, with All Questions for the Super Admin only. */
export const DSG_ALL_QUESTIONS_ONLY = true;
