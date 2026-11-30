namespace RotaryApi.Services;

/// <summary>Costs and head counts of a project: never below zero.</summary>
public static class ProjectNumbers
{
    public static string? Validate(params decimal?[] values) =>
        values.Any(v => v < 0) ? "Amounts and counts cannot be negative." : null;

    /// <summary>Meeting attendance is a share of the members on roll (or of the board for BOD meetings): at most 100%.</summary>
    public static string? ValidateAttendance(decimal? attendancePercentage) =>
        attendancePercentage > 100 ? "Attendance cannot be more than the members on roll (100%)." : null;
}
