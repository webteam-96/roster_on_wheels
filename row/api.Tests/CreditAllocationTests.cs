using RotaryApi.Services;

namespace RotaryApi.Tests;

public class CreditAllocationTests
{
    [Fact]
    public void Allocate_ReturnsNull_WhenTheWalletIsShort_SoNothingIsDeducted()
    {
        Assert.Null(CreditAllocation.Allocate(new List<(int, int)>(), 25));
        Assert.Null(CreditAllocation.Allocate(new List<(int, int)> { (1, 10), (2, 14) }, 25));
    }

    [Fact]
    public void Allocate_TakesOldestRowsFirst_AndNeverMoreThanARowHas()
    {
        var plan = CreditAllocation.Allocate(new List<(int, int)> { (7, 10), (8, 0), (9, -3), (4, 30) }, 25);
        Assert.NotNull(plan);
        Assert.Equal(new List<(int, int)> { (7, 10), (4, 15) }, plan);
    }

    [Fact]
    public void Allocate_ExactBalance_Succeeds_AndAvailableIgnoresOverdrawnRows()
    {
        var rows = new List<(int, int)> { (1, 5), (2, -2), (3, 20) };
        Assert.Equal(25, CreditAllocation.Available(rows));
        Assert.Equal(2, CreditAllocation.Allocate(rows, 25)!.Count);
    }
}
