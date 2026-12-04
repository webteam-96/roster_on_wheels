namespace RotaryApi.Services;

/// <summary>
/// Quarterly / month-wise TARGET SPLIT pilot. ROW default: open to every club and district. Configure
/// GoalSetting:SplitPilot:ClubIds / DistrictIds (pk ids) to narrow it to a pilot; the web helper
/// (admin/src/utils/goalSplitPilot.ts, NEXT_PUBLIC_GOAL_SPLIT_PILOT_*_IDS) must carry the same lists.
/// (RIZones hard-coded its own club 2765 / district 2, so ROW refused every split with a 400.)
/// </summary>
public static class GoalTargetSplitPilot
{
    private static int[] _clubIds = Array.Empty<int>();
    private static int[] _districtIds = Array.Empty<int>();

    /// <summary>Called once at startup (Program.cs).</summary>
    public static void Configure(IConfiguration config)
    {
        _clubIds = config.GetSection("GoalSetting:SplitPilot:ClubIds").Get<int[]>() ?? Array.Empty<int>();
        _districtIds = config.GetSection("GoalSetting:SplitPilot:DistrictIds").Get<int[]>() ?? Array.Empty<int>();
    }

    private static bool PilotOnly => _clubIds.Length > 0 || _districtIds.Length > 0;

    public static bool AllowsClub(int clubId) => !PilotOnly || _clubIds.Contains(clubId);

    public static bool AllowsDistrict(int districtId) => !PilotOnly || _districtIds.Contains(districtId);

    /// <summary>Message shown when someone outside the pilot reaches a split endpoint.</summary>
    public const string NotInPilotMessage =
        "The quarterly / month-wise target split is still being tested and is not open for this club or district yet.";
}
