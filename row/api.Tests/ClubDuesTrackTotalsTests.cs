using RotaryApi.DTOs;
using RotaryApi.Services;
using Xunit;

namespace RotaryApi.Tests;

// DA-04 (district admin QA 30 Nov): a "Fully Paid" club showed "Paid $0.00" because its members
// were flagged paid with no payment rows behind them.
public class ClubDuesTrackTotalsTests
{
    private static ClubDuesClubListDto Club(int members, int paid, int unrecorded = 0,
        decimal offlinePaid = 0, decimal onlinePaid = 0, bool hasOnline = false) => new()
    {
        MemberCount = members, PaidCount = paid, UnrecordedPaidCount = unrecorded,
        OfflinePerMemberRate = 100, OnlinePerMemberRate = 100, PerMemberRate = 100,
        OfflinePaid = offlinePaid, OnlinePaid = onlinePaid, HasOnlinePaid = hasOnline,
    };

    [Fact]
    public void Members_paid_without_payment_rows_count_as_offline_paid()
    {
        var r = Club(members: 3, paid: 3, unrecorded: 3);
        ClubDuesService.ApplyTrackTotals(r, independent: true, surcharge: 0);
        Assert.Equal("Fully Paid", r.Status);
        Assert.Equal(300m, r.OfflinePaid);
        Assert.Equal(300m, r.TotalPaid);
        Assert.False(r.PaidOnline);
    }

    [Fact]
    public void Recorded_payments_are_not_counted_twice()
    {
        var r = Club(members: 4, paid: 2, unrecorded: 0, offlinePaid: 200);
        ClubDuesService.ApplyTrackTotals(r, independent: true, surcharge: 0);
        Assert.Equal("Partial", r.Status);
        Assert.Equal(200m, r.TotalPaid);
        Assert.Equal(2, r.UnpaidCount);
    }

    [Fact]
    public void Unpaid_club_has_nothing_paid()
    {
        var r = Club(members: 5, paid: 0);
        ClubDuesService.ApplyTrackTotals(r, independent: false, surcharge: 10);
        Assert.Equal("Unpaid", r.Status);
        Assert.Equal(0m, r.TotalPaid);
        Assert.Null(r.PaidOnline);
        Assert.Equal(550m, r.OnlineAmount);
    }
}
