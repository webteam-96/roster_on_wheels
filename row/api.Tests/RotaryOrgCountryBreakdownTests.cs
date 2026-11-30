using RotaryApi.Controllers;

namespace RotaryApi.Tests;

public class RotaryOrgCountryBreakdownTests
{
    [Fact]
    public void Top_ten_countries_by_clubs_then_the_rest_summed()
    {
        var rows = Enumerable.Range(1, 12).Select(i => ($"C{i:00}", i, i * 10)).ToList();
        var result = RotaryOrgManualSyncController.CountryBreakdown(rows);
        Assert.Equal(11, result.Count);
        Assert.Equal("C12", result[0].country);
        Assert.Equal(("Other countries", 1 + 2, 10 + 20), result[10]);
        Assert.Equal(3, RotaryOrgManualSyncController.CountryBreakdown(rows.Take(3)).Count);
    }
}
