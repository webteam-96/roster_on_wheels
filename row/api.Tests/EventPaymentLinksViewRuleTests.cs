using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Xunit;

namespace RotaryApi.Tests;

/// <summary>14 Dec, owner: a district admin may view (not change) the event payment links of the clubs in their
/// district, as in RIZones but inside ROW's tenant rule. Every GET uses the view check; every write keeps the
/// manager check.</summary>
public class EventPaymentLinksViewRuleTests
{
    private static string Source([CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", "Controllers", "EventPaymentLinksController.cs"));

    // (verb, body of the action up to the next [Http...] attribute)
    private static IEnumerable<(string Verb, string Body)> Actions()
    {
        var src = Source();
        var marks = Regex.Matches(src, @"\[Http(Get|Post|Put|Patch|Delete)\b");
        for (var i = 0; i < marks.Count; i++)
        {
            var end = i + 1 < marks.Count ? marks[i + 1].Index : src.Length;
            yield return (marks[i].Groups[1].Value, src[marks[i].Index..end]);
        }
    }

    [Fact]
    public void Writes_never_use_the_view_check()
    {
        var writes = Actions().Where(a => a.Verb != "Get").ToList();
        Assert.NotEmpty(writes);
        Assert.All(writes, a =>
        {
            Assert.DoesNotContain("CanViewLinkAsync(", a.Body);
            Assert.DoesNotContain("ViewsAsync(", a.Body);
        });
    }

    [Fact]
    public void Reads_of_a_link_use_the_view_check()
    {
        // subgroup-years is a year lookup, not tied to one link
        var reads = Actions().Where(a => a.Verb == "Get" && a.Body.Contains("StatusCode(403") && !a.Body.Contains("\"subgroup-years\"")).ToList();
        Assert.True(reads.Count >= 10, $"expected the 10 guarded GETs, found {reads.Count}");
        Assert.All(reads, a => Assert.Matches(@"CanViewLinkAsync\(|ViewsAsync\(", a.Body));
    }

    [Fact]
    public void View_check_for_a_club_is_managers_only_not_members()
    {
        Assert.Contains("ReadAllowedAsync(_connectionString, me, true, clubId.Value, members: false)", Source());
    }
}
