namespace RotaryApi.Services;

// Disha Goals (user 2026-11-18): the Goal Setting / RCC boxes shown in the Disha Overview get their OWN Disha goal
// (table disha_rcc_goal) - set only by the RI Director / Super Admin / DG, never by a Rotary.org sync or RISAO import.
// Goals lock per district + section (disha_goal_lock), like Goal Overview: a locked section is read only for everyone
// (RI Director / SA / DG) until the RI Director / SA unlock it. Same list as rotary-frontend/src/lib/dishaRccGoals.ts.
public static class DishaRccGoals
{
    public static readonly string[] Sections = { "reach", "impact", "adapt", "engage", "other" };

    static string R(string name) => "rotary_" + System.Text.RegularExpressions.Regex.Replace(name.ToLowerInvariant(), "[^a-z0-9]+", "_") + "_target";

    // The goal box of each card -> its section, by OUR category (user 2026-12-01): Membership = reach, Foundation = impact,
    // Public Image = adapt, Youth Service = engage.
    public static readonly Dictionary<string, string> GoalKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        ["new_clubs"] = "reach", ["new_members"] = "reach", ["new_women_members"] = "reach",
        [R("New member sponsorship")] = "reach", [R("Strategic plan")] = "reach", [R("Club bylaws review")] = "reach",
        [R("Leadership development participation")] = "reach", [R("District conference attendance")] = "reach", [R("District training participation")] = "reach",
        [R("Rotary Action Group participation")] = "reach", [R("Rotary Fellowship participation")] = "reach",
        ["annual_fund_target"] = "impact", ["polio_plus_target"] = "impact", [R("Major gifts")] = "impact",
        [R("Bequest Society members")] = "impact", [R("Benefactors")] = "impact",
        [R("Media stories about club projects")] = "adapt", [R("Service projects")] = "adapt", [R("Service participation")] = "adapt",
        [R("Social activities")] = "adapt", [R("Online presence")] = "adapt", [R("Update website and social media")] = "adapt",
        [R("Use of official Rotary promotional materials")] = "adapt",
        ["rotaract_new_clubs_target"] = "engage", ["interact_new_clubs_target"] = "engage", [R("RYLA participation")] = "engage",
        [R("Inbound Youth Exchange students")] = "engage", [R("Outbound Youth Exchange students")] = "engage",
    };

    static string Norm(string s) => new string((s ?? "").ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());

    // A Disha category -> its section (the 4 default categories carry the Rotary.org section names).
    public static string SectionOfCategory(string? category) => Norm(category ?? "") switch
    {
        "expandourreach" => "reach",
        "increaseourimpact" => "impact",
        "increaseourabilitytoadapt" => "adapt",
        "enhanceparticipantengagement" => "engage",
        _ => "other",
    };
}
