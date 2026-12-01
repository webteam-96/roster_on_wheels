using RotaryApi.Services;
using Xunit;

namespace RotaryApi.Tests;

// RIZones a53f383b (1 Dec): a project waiting on (or refused) a beneficiary-limit request counts again. ROW never had
// the beneficiary-approval rule nor project moderation (both removed 2026-10-23), so no approval of any kind may hide a
// project from the count, the child-entry sums or the email buckets.
public class ProjectCountRulesTests
{
    private static readonly ProjectCountFilter F = new();

    [Fact]
    public void A_project_counts_on_live_and_one_row_per_project_only()
    {
        var sql = F.CountsAsProject("projects_2026_27");
        Assert.Contains("p.isdeleted = 0 AND p.is_active = 1", sql);
        Assert.Contains("parent_project_id", sql);
        Assert.DoesNotContain("approval", sql, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("beneficiar", sql, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Child_entries_add_every_live_repeat_without_an_approval_filter()
    {
        var join = F.ChildJoin("projects_2026_27");
        Assert.Contains("ch.isdeleted = 0 AND ch.is_active = 1", join);
        Assert.DoesNotContain("approval", join, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("AS ChildCost", ProjectCountFilter.ChildCols());
        Assert.StartsWith("0 AS ChildCount", ProjectCountFilter.ChildCols(withChildren: false));
    }

    [Fact]
    public void Email_buckets_are_repeat_one_time_or_ongoing_only()
    {
        var b = F.BucketExpr("projects_2026_27");
        Assert.Contains("'repeat'", b);
        Assert.Contains("'one_time'", b);
        Assert.Contains("'ongoing'", b);
        Assert.DoesNotContain("'moderator'", b);
        Assert.DoesNotContain("'beneficiary'", b);
    }
}
