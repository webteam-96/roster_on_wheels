using System.Runtime.CompilerServices;
using Xunit;

namespace RotaryApi.Tests;

/// <summary>11 Dec, RIZones parity pass "port-D" (qa/fix/port-d.md): source checks that the Rotary.org sync worker
/// behaviour found missing by qa/fix/rizones-compare-api.md (second pass, findings 19, 20) stays ported, and that
/// the goal source dates leave the API in UTC (owner: never IST).</summary>
public class PortDTests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", relative));

    private const string Sweep = "workers/RotaryOrgSyncWorker/Services/ClubMemberSweepWorker.cs";

    // Finding 19: the per-club "members synced as on" date is written by the daily delta, the reconcile and the sweep
    [Fact]
    public void Sweep_writes_the_per_club_member_sync_date_in_utc()
    {
        var src = Source(Sweep);
        Assert.Contains("await SaveClubSyncStatusAsync(null, true, null, new(), ct);", src);
        Assert.Contains("await SaveClubSyncStatusAsync(checkedRids, false, null, new(), ct);", src);
        Assert.Contains("await SaveClubSyncStatusAsync(okRids, _confirmAllSynced, filterDistricts ? districtNumbers : null, failedClubs, ct);", src);
        Assert.Contains("SELECT c.pk_club_id, UTC_TIMESTAMP() FROM club_master c", src);
        Assert.Contains("ON DUPLICATE KEY UPDATE LastOkUtc = VALUES(LastOkUtc)", src);
    }

    // Finding 20: Home is stored as "Residence" and matches an existing "Residential" row, so no second home row
    [Fact]
    public void Sweep_keeps_one_home_address_row()
    {
        var src = Source(Sweep);
        Assert.Contains("=> \"Residence\",", src);
        Assert.DoesNotContain("=> \"Residential\",", src);
        Assert.Contains("@T IN ('Residence','Residential') AND AddressType IN ('Residence','Residential')", src);
    }

    // Owner: never IST. Stored UTC goes out as UTC ("Z" by UtcDateTimeConverter); the page shows the viewer's zone.
    [Fact]
    public void Goal_source_dates_are_not_shifted_to_ist()
    {
        Assert.DoesNotContain("INTERVAL 330 MINUTE", Source("api/Controllers/GoalSettingRotaryController.cs"));
    }
}
