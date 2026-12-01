namespace RotaryApi.Services;

/// <summary>
/// The 4 Rotary.org (RCC) section names shown WITH their plain name (user 2026-11-26: "everywhere" - most people do not
/// know the Rotary.org names): "Expand Our Reach (Membership)", "Increase Our Impact (Foundation)",
/// "Increase Our Ability to Adapt (Public Image)", "Enhance Participant Engagement (Youth Service)".
/// DISPLAY ONLY - the stored names stay as they are (they match the RCC questions); use this where a name is shown
/// (reports, the public district website) and never where a name is compared.
/// </summary>
public static class RccSectionNames
{
    private static readonly Dictionary<string, string> Plain = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Expand Our Reach"] = "Membership",
        ["Increase Our Impact"] = "Foundation",
        ["Increase Our Ability to Adapt"] = "Public Image",
        ["Enhance Participant Engagement"] = "Youth Service",
    };

    /// "Expand Our Reach" -> "Expand Our Reach (Membership)"; any other name (or one already in brackets) unchanged.
    public static string WithPlain(string? name)
    {
        var n = (name ?? "").Trim();
        return Plain.TryGetValue(n, out var p) ? $"{n} ({p})" : name ?? "";
    }
}
