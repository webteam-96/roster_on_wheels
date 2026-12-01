using RotaryApi.Services;

namespace RotaryApi.Tests;

// 1 Dec port: the avenue Word report printed "Rotary Club of Rotary Club of ..." for ROW's full club names.
public class ClubTitleTests
{
    [Theory]
    [InlineData("Rotary Club of Thane City View", "Rotary Club of Thane City View")]
    [InlineData("Lake Shore", "Rotary Club of Lake Shore")]
    [InlineData("Rotaract Club of Pune", "Rotaract Club of Pune")]
    public void PrefixOnlyWhenMissing(string name, string title) =>
        Assert.Equal(title, ClubMonthlyReportWordBuilder.ClubTitle(name));
}
