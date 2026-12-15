using RotaryApi.Services;

namespace RotaryApi.Tests;

public class RecordedMeetingsTests
{
    [Theory]
    [InlineData("Weekly meeting", " weekly Meeting ", true)]
    [InlineData("Weekly meeting", "Board meeting", false)]
    public void An_entry_with_the_same_title_is_the_same_meeting(string entry, string meeting, bool same) =>
        Assert.Equal(same, RecordedMeetings.SameTitle(entry, meeting));

    [Fact]
    public void A_long_title_is_shortened_and_still_recognised()
    {
        var full = new string('a', 49) + " bcd";
        var entry = RecordedMeetings.Short(full);
        Assert.True(entry.Length <= RecordedMeetings.TitleLength);
        Assert.True(RecordedMeetings.SameTitle(entry, full));
    }
}
