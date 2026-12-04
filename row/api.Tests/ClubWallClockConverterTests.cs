using System.Text.Json;
using RotaryApi.DTOs;

namespace RotaryApi.Tests;

/// Task #12: a club form's zone-less time reaches ZoneTime.ClubInputToStoredAsync as the club's wall-clock (Unspecified),
/// whatever zone the browser is in, so the club-zone conversion runs and load + save never drifts.
public class ClubWallClockConverterTests
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    [Fact]
    public void ZoneLessMeetingTime_StaysClubWallClock()
    {
        var dto = JsonSerializer.Deserialize<CreateAttendanceDto>("{\"eventName\":\"x\",\"eventDateTime\":\"2026-12-11T18:00:00\"}", Web)!;
        Assert.Equal(new DateTime(2026, 12, 11, 18, 0, 0), dto.EventDateTime);
        Assert.Equal(DateTimeKind.Unspecified, dto.EventDateTime.Kind);
    }

    [Fact]
    public void SlotTimes_IncludingNullableEnd_StayClubWallClock()
    {
        var slot = JsonSerializer.Deserialize<SaveVolunteerSlotDto>("{\"startsAt\":\"2026-12-11T18:00\",\"endsAt\":\"2026-12-11T19:30\"}", Web)!;
        Assert.Equal(DateTimeKind.Unspecified, slot.StartsAt.Kind);
        Assert.Equal(new DateTime(2026, 12, 11, 19, 30, 0), slot.EndsAt);
        Assert.Null(JsonSerializer.Deserialize<SaveVolunteerSlotDto>("{\"startsAt\":\"2026-12-11T18:00\",\"endsAt\":null}", Web)!.EndsAt);
    }
}
