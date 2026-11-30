using System.Text.Json;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Tests;

// AG app QA 2026-11-30.
public class AgDashboardAppQaTests
{
    private static readonly JsonSerializerOptions Camel = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    // AG-02: the app reads `meetings` / `totalMeetings` on My Clubs and Membership. When the server stopped sending
    // them every club showed 0 meetings while the District view (same club_attendance count) showed 2 and 1.
    [Fact]
    public void Clubs_and_membership_send_the_meetings_the_app_reads()
    {
        var club = JsonSerializer.Serialize(new AgClubSummaryDto { Meetings = 2 }, Camel);
        var row = JsonSerializer.Serialize(new AgMembershipClubRowDto { Meetings = 1 }, Camel);
        var clubs = JsonSerializer.Serialize(new AgClubsResponse { TotalMeetings = 3 }, Camel);
        var membership = JsonSerializer.Serialize(new AgMembershipResponse { TotalMeetings = 3 }, Camel);

        Assert.Contains("\"meetings\":2", club);
        Assert.Contains("\"meetings\":1", row);
        Assert.Contains("\"totalMeetings\":3", clubs);
        Assert.Contains("\"totalMeetings\":3", membership);
    }

    // AG-03: a person in two AG clubs counts once; honorary-only people are counted apart.
    [Fact]
    public void Ag_member_total_counts_each_person_once()
    {
        var t = DistrictMemberCounts.Tally(new[] { (1, false), (1, false), (2, false), (3, true), (2, true) });
        Assert.Equal(2, t.Members);
        Assert.Equal(1, t.Honorary);
    }

    // AG-04: dollar and rupee projects are converted to the district currency before they are added.
    [Fact]
    public void Total_cost_converts_each_project_before_adding()
    {
        var rates = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase) { ["USD"] = 1m, ["INR"] = 0.01m };
        var projects = new[]
        {
            new AgProjectRowDto { Cost = 46m, Currency = "USD" },
            new AgProjectRowDto { Cost = 1_000m, Currency = "INR" },
        };
        Assert.Equal(5_600m, AgDashboardService.TotalCostIn(projects, "INR", rates));
        Assert.Equal(56m, AgDashboardService.TotalCostIn(projects, "USD", rates));
    }
}
