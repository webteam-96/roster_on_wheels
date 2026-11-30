using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using RotaryApi.Controllers;
using RotaryApi.Services;
using Xunit;

namespace RotaryApi.Tests;

/// QR-ATTENDANCE: the server-side checks of a scanned living QR (MobileAttendanceQrController.Scan).
/// Codes are built with the same recipe as the app (RA1.member.date.tick.sig); everything before the
/// database write is checked here. A genuine burst must pass validation and reach the database step.
public sealed class AttendanceQrScanTests
{
    private const string Secret = "qr-test-secret";
    private const int Member = 2212;

    private static MobileAttendanceQrController Controller() => new(
        new AdminYearGuard(null!, new ConfigurationBuilder().Build()),
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AttendanceQr:Secret"] = Secret,
            ["ConnectionStrings:DefaultConnection"] = "Server=127.0.0.1;Port=1;Database=none;User Id=x;Password=x;Connection Timeout=1;",
        }).Build());

    private static string Today => DateTime.UtcNow.ToString("yyyyMMdd");
    private static long NowTick => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() / 500;

    private static string Code(int member, string date, long tick, string? sig = null)
    {
        var dayKey = HMACSHA256.HashData(Encoding.UTF8.GetBytes(Secret), Encoding.UTF8.GetBytes($"day|{member}|{date}"));
        sig ??= Convert.ToBase64String(HMACSHA256.HashData(dayKey, Encoding.UTF8.GetBytes($"{member}|{tick}"))[..12])
            .TrimEnd('=').Replace('+', '-').Replace('/', '_');
        return $"RA1.{member}.{date}.{tick}.{sig}";
    }

    private static async Task<string> Refused(params string[] codes)
    {
        var r = await Controller().Scan(1, new MobileAttendanceQrController.ScanDto { Codes = codes.ToList() });
        var bad = Assert.IsType<BadRequestObjectResult>(r);
        return bad.Value!.ToString()!;
    }

    [Fact]
    public async Task OneFrame_IsRejectedAsPhoto() =>
        Assert.Contains("photo", await Refused(Code(Member, Today, NowTick)));

    [Fact]
    public async Task SameFrameTwice_IsRejectedAsPhoto()
    {
        var c = Code(Member, Today, NowTick);
        Assert.Contains("photo", await Refused(c, c));
    }

    [Fact]
    public async Task FramesFromTwoSeparatePhotos_AreRejected() =>
        Assert.Contains("photo", await Refused(Code(Member, Today, NowTick - 20), Code(Member, Today, NowTick)));

    [Fact]
    public async Task OldRecording_IsRejectedAsStale() =>
        Assert.Contains("stale", await Refused(Code(Member, Today, NowTick - 120), Code(Member, Today, NowTick - 119)));

    [Fact]
    public async Task ForgedSignature_IsRejected() =>
        Assert.Contains("not valid", await Refused(Code(Member, Today, NowTick - 1), Code(Member, Today, NowTick, "AAAAAAAAAAAAAAAA")));

    [Fact]
    public async Task TwoMembersMixed_AreRejected() =>
        Assert.Contains("Mixed", await Refused(Code(Member, Today, NowTick - 1), Code(Member + 1, Today, NowTick)));

    [Fact]
    public async Task OldDayKey_IsRejected()
    {
        var old = DateTime.UtcNow.AddDays(-3).ToString("yyyyMMdd");
        Assert.Contains("another day", await Refused(Code(Member, old, NowTick - 1), Code(Member, old, NowTick)));
    }

    [Fact]
    public async Task NotAnAttendanceCode_IsRejected() =>
        Assert.Contains("not an attendance QR", await Refused("https://example.org", "RA1.x.y"));

    [Fact]
    public async Task GenuineBurst_PassesValidation_AndReachesTheDatabaseStep()
    {
        var c = Controller();
        // No database in unit tests: a genuine scan gets past every check and fails only when it opens the connection.
        var ex = await Record.ExceptionAsync(() => c.Scan(1, new MobileAttendanceQrController.ScanDto
        {
            Codes = new() { Code(Member, Today, NowTick - 2), Code(Member, Today, NowTick - 1), Code(Member, Today, NowTick) },
        }));
        Assert.NotNull(ex);
        Assert.Contains("MySql", ex!.GetType().FullName);
    }
}
