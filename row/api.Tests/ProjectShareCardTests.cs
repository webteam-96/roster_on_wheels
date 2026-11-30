using RotaryApi.Services;

namespace RotaryApi.Tests;

// The three share card designs (RIZones 2026-11-20 port) draw a full card, with and without photos, and never throw.
public class ProjectShareCardTests
{
    private static ProjectShareCardData FullCard() => new()
    {
        Title = "Blood donation camp at the community hall with a fairly long project title",
        ClubDisplayName = "Rotary Club of Example",
        DistrictNumber = "5656",
        AreaOfFocus = "Disease prevention and treatment",
        Summary = new string('x', 40) + " " + new string('y', 200),
        FooterHost = "club.example.org",
        TypeLabel = "Community Service",
        DateText = "13 Aug 2026",
        Location = "Community hall",
        Stats = Enumerable.Range(1, 8).Select(i => ($"USD {i * 1000:#,##0}", $"Figure {i}")).ToList(),
        Facts = Enumerable.Range(1, 6).Select(i => ($"Fact {i}", $"Value {i}")).ToList(),
    };

    [Theory]
    [InlineData(null)]
    [InlineData("b")]
    [InlineData("c")]
    public void Each_design_renders_a_1200x630_png(string? design)
    {
        foreach (var d in new[] { FullCard(), new ProjectShareCardData { Title = "Short" } })
        {
            var png = ProjectShareCardBuilder.Render(d, design);
            Assert.True(png.Length > 1000);
            Assert.Equal(new byte[] { 0x89, 0x50, 0x4E, 0x47 }, png[..4]);
            // IHDR width / height (big-endian) at bytes 16..23.
            Assert.Equal(1200, (png[16] << 24) | (png[17] << 16) | (png[18] << 8) | png[19]);
            Assert.Equal(630, (png[20] << 24) | (png[21] << 16) | (png[22] << 8) | png[23]);
        }
    }
}
