using System.Globalization;
using System.Text.RegularExpressions;

namespace RotaryApi.Services;

/// <summary>
/// Server-side input rules shared by the money and setup endpoints (QA fix pass, 11 Dec 2026). Each rule answers
/// null when the value is fine, else the plain message for a 400.
/// </summary>
public static partial class ValueRules
{
    /// <summary>Largest single money amount any screen stores (fits DECIMAL(12,2) with room).</summary>
    public const decimal MaxMoney = 999_999_999.99m;

    /// <summary>Largest count (credits, points per item, sort order) a setup screen accepts.</summary>
    public const int MaxCount = 10_000_000;

    public static string? Money(decimal? value, string label, bool zeroAllowed = true, decimal max = MaxMoney) =>
        value is not { } v ? null
        : v < 0 ? $"{label} cannot be negative."
        : v == 0 && !zeroAllowed ? $"{label} must be more than 0."
        : v > max ? $"{label} is too large (limit {max.ToString("#,##0.##", CultureInfo.InvariantCulture)})."
        // Refused, never rounded without telling: 12.345 saved as 12.35 is not what was typed (DEEP-MNY-MDU-06).
        : decimal.Round(v, 2) != v ? $"{label} can have at most two decimal places."
        : null;

    /// <summary>One vendor split of a payment link: a money amount, or (AmountType 2) a percentage above 0 up to 100
    /// with any decimals (33.333).</summary>
    public static string? Split(decimal value, bool isPercentage) =>
        !isPercentage ? Money(value, "Split amount")
        : value <= 0 || value > 100 ? "Split percentage must be above 0 and at most 100."
        : null;

    /// <summary>Blank, or email addresses separated by comma or semicolon (a CC line). Same shape as [OptionalEmail].</summary>
    public static string? EmailList(string? value, string label) =>
        string.IsNullOrWhiteSpace(value) || value.Split(new[] { ',', ';' }, StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).All(e => EmailShape().IsMatch(e))
            ? null : $"{label} must be valid email addresses, separated by commas.";

    public static string? Count(long? value, string label, long min = 0, long max = MaxCount) =>
        value is not { } v ? null
        : v < min ? (min == 0 ? $"{label} cannot be negative." : $"{label} must be at least {min}.")
        : v > max ? $"{label} is too large (limit {max.ToString("#,##0", CultureInfo.InvariantCulture)})."
        : null;

    public static string? Required(string? value, string label) =>
        string.IsNullOrWhiteSpace(value) ? $"{label} is required." : null;

    /// <summary>A phone number as people type it: digits with optional +, spaces, dashes, brackets; 6 to 15 digits.</summary>
    public static string? Phone(string? value, string label = "Mobile number")
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var digits = value.Count(char.IsDigit);
        return PhoneShape().IsMatch(value.Trim()) && digits is >= 6 and <= 15 ? null : $"{label} is not a valid phone number.";
    }

    /// <summary>The first failing rule, or null.</summary>
    public static string? First(params string?[] errors) => errors.FirstOrDefault(e => e != null);

    [GeneratedRegex(@"^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$")]
    private static partial Regex EmailShape();

    [GeneratedRegex(@"^\+?[0-9 ()\-]+$")]
    private static partial Regex PhoneShape();
}

/// <summary>
/// District Awards (citation): the points a club earns on a manual item are worked out here from the district's
/// rule, never taken from the request (DEEP-MNY-CIT-43). Same arithmetic as the club form on web and app.
/// </summary>
public static class CitationRules
{
    /// <summary>Largest count a club can type into a number item.</summary>
    public const decimal MaxAnswer = 100_000m;

    /// <summary>Legacy casings ("Yes/No", "Choose One", "Number") to number | yesno | choose_one | text.</summary>
    public static string AnswerType(string? raw, bool hasOptions)
    {
        var r = AnswerTypeKey(raw);
        if (r == "text") return "text";
        if (YesNoSpellings.Contains(r)) return "yesno";
        if (ChooseOneSpellings.Contains(r) || hasOptions) return "choose_one";
        return "number";
    }

    private static readonly string[] YesNoSpellings = { "yesno", "yn", "boolean", "bool", "yes", "no" };
    private static readonly string[] ChooseOneSpellings = { "chooseone", "choose", "select", "option", "options", "radio" };

    private static string AnswerTypeKey(string? raw) => Regex.Replace((raw ?? "").ToLowerInvariant().Trim(), @"[\s_\-/]", "");

    /// <summary>True for every spelling AnswerType maps on purpose (anything else would silently become "number").</summary>
    public static bool KnownAnswerType(string? raw) =>
        AnswerTypeKey(raw) is var r && (r is "number" or "text" || YesNoSpellings.Contains(r) || ChooseOneSpellings.Contains(r));

    /// <summary>Setup rule for one item: no negative points, a bonus range that runs low to high.</summary>
    public static string? Setup(int points, int bonusPoints, int minBonus, int maxBonus) =>
        ValueRules.First(
            ValueRules.Count(points, "Points"),
            ValueRules.Count(bonusPoints, "Bonus points"),
            ValueRules.Count(minBonus, "Bonus range"),
            ValueRules.Count(maxBonus, "Bonus range"),
            maxBonus > 0 && minBonus > maxBonus ? "Bonus range: the lower value cannot be above the higher value." : null);

    /// <summary>Points and bonus for one answer. <paramref name="error"/> is set for an answer that cannot be scored.</summary>
    public static (decimal Points, decimal Bonus) Score(string answerType, decimal points, bool isBonus, decimal bonusPoints,
        int minBonus, int maxBonus, IReadOnlyDictionary<string, decimal> options, string? answer, out string? error)
    {
        error = null;
        answer = answer?.Trim();
        switch (answerType)
        {
            case "text":
                return (0, 0);
            case "yesno":
                return (string.Equals(answer, "yes", StringComparison.OrdinalIgnoreCase) ? points : 0, 0);
            case "choose_one":
                if (string.IsNullOrEmpty(answer)) return (0, 0);
                if (options.TryGetValue(answer, out var optionPoints)) return (optionPoints, 0);
                error = "The chosen option is not one of this item's options.";
                return (0, 0);
        }
        if (string.IsNullOrEmpty(answer)) return (0, 0);
        if (!decimal.TryParse(answer, NumberStyles.Number, CultureInfo.InvariantCulture, out var n))
        {
            error = "Enter a number.";
            return (0, 0);
        }
        if (n < 0) { error = "Points cannot be negative. Please enter 0 or more."; return (0, 0); }
        if (n > MaxAnswer) { error = "The number entered is too large."; return (0, 0); }
        if (n == 0) return (0, 0);
        decimal earned = n * points, bonus = 0;
        if (isBonus)
        {
            if (minBonus == 0 && maxBonus == 0) bonus = bonusPoints;
            else
            {
                if (minBonus > 0 && n >= minBonus) bonus = bonusPoints;
                if (maxBonus > 0 && n > maxBonus) earned = maxBonus * points;
            }
        }
        return (earned, bonus);
    }
}
