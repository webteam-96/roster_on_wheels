namespace RotaryApi.Services;

/// <summary>Costs and head counts of a project: never below zero.</summary>
public static class ProjectNumbers
{
    // N05 (QA 2026-11-30): sensible ceilings so a stray extra digit is refused, not saved.
    public const decimal MaxAmount = 100_000_000_000m;   // 100 billion in any currency
    public const int MaxCount = 10_000_000;              // people or man hours on one project

    public static string? Validate(params decimal?[] values) =>
        values.Any(v => v < 0) ? "Amounts and counts cannot be negative." : null;

    /// <summary>Every club and district project save: four amounts and five counts, in the DTOs' order.</summary>
    public static string? ValidateProject(decimal? cost, decimal? sanctioned, decimal? received, decimal? spent,
        int? beneficiaries, int? manHours, int? rotarians, int? rotaractors, int? rcc)
    {
        if (Validate(cost, sanctioned, received, spent, beneficiaries, manHours, rotarians, rotaractors, rcc) is { } negative)
            return negative;
        if (new[] { cost, sanctioned, received, spent }.Any(v => v > MaxAmount))
            return $"Amounts cannot be more than {MaxAmount:N0}.";
        if (new[] { beneficiaries, manHours, rotarians, rotaractors, rcc }.Any(v => v > MaxCount))
            return $"Counts and man hours cannot be more than {MaxCount:N0}.";
        return null;
    }

    /// <summary>Meeting attendance is a share of the members on roll (or of the board for BOD meetings): at most 100%.</summary>
    public static string? ValidateAttendance(decimal? attendancePercentage) =>
        attendancePercentage > 100 ? "Attendance cannot be more than the members on roll (100%)." : null;

    /// <summary>
    /// N10: the percentage a meeting shows, worked out from the head count and the roll (or board) it was taken
    /// against, as the club dashboard does. The stored figure is used only when there is no base to divide by.
    /// </summary>
    public static decimal? AttendancePercent(int? attendance, int onRoll, decimal? stored)
    {
        var pct = attendance > 0 && onRoll > 0 ? Math.Round((decimal)attendance.Value / onRoll * 100, 2) : stored;
        return pct is null ? null : Math.Min(100m, pct.Value);
    }
}

/// <summary>Text of a project save, checked against the year-table column sizes so a long value is a 400, not a
/// MySQL "Data too long" 500 (#68).</summary>
public static class ProjectText
{
    public const int Caption = 500;

    /// <summary>The first field over its limit as a message, or null. Field: (label, value, column size).</summary>
    public static string? Validate(IEnumerable<string?>? captions, params (string Label, string? Value, int Max)[] fields)
    {
        foreach (var (label, value, max) in fields)
            if (value?.Length > max) return $"{label} must be {max} characters or less.";
        return captions?.Any(c => c?.Length > Caption) == true ? $"Photo captions must be {Caption} characters or less." : null;
    }
}
