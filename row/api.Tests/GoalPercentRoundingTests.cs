using RotaryApi.Services;
using Xunit;

namespace RotaryApi.Tests;

// DA-07: 1 new club of 118 planned (0.85%) was shown as "1 %".
public class GoalPercentRoundingTests
{
    [Theory]
    [InlineData(0.847, 0.8)]
    [InlineData(2.5, 2.5)]
    [InlineData(9.94, 9.9)]
    [InlineData(9.96, 10)]
    [InlineData(10.4, 10)]
    [InlineData(66.5, 67)]
    [InlineData(0, 0)]
    public void One_decimal_below_ten_whole_from_ten(double raw, double expected)
        => Assert.Equal((decimal)expected, GoalSettingService.RoundPct((decimal)raw));
}
