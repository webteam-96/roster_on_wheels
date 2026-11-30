using System.Reflection;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using RotaryApi.Privacy;

namespace RotaryApi.Tests;

/// <summary>POST/GET api/privacy/me/erase-request: the member's own deletion request (Google Play in-app deletion).</summary>
public class PrivacySelfEraseTests
{
    /// <summary>Stands in for the database: one open request per member, as the service's SQL keeps it.</summary>
    private sealed class FakeService() : PrivacyService(new ConfigurationBuilder().Build(), null!, NullLogger<PrivacyService>.Instance)
    {
        public readonly Dictionary<int, PrivacyRequestDto> Open = new();
        public readonly List<int> Calls = new();
        private int _next = 1;

        public override Task<PrivacyRequestDto> RequestSelfErasureAsync(int memberId)
        {
            Calls.Add(memberId);
            if (!Open.TryGetValue(memberId, out var r))
                Open[memberId] = r = new PrivacyRequestDto { Id = _next++, Kind = "erase", Status = "awaiting_approval", MemberId = memberId };
            return Task.FromResult(r);
        }

        public override Task<PrivacyRequestDto?> MySelfErasureAsync(int memberId) =>
            Task.FromResult(Open.TryGetValue(memberId, out var r) ? r : null);
    }

    private static PrivacyController Controller(FakeService svc, int? memberId)
    {
        var identity = memberId is { } id ? new ClaimsIdentity(new[] { new Claim("memberId", id.ToString()) }, "test") : new ClaimsIdentity();
        return new PrivacyController(svc) { ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) } } };
    }

    private static T Body<T>(IActionResult result) => Assert.IsType<T>(Assert.IsType<OkObjectResult>(result).Value!);
    private static object Value(IActionResult result) => Assert.IsType<OkObjectResult>(result).Value!;

    [Fact]
    public async Task Creates_an_erasure_request_for_the_signed_in_member_awaiting_approval()
    {
        var svc = new FakeService();
        var r = Body<PrivacyRequestDto>(await Controller(svc, 42).RequestMyErasure());
        Assert.Equal(42, r.MemberId);
        Assert.Equal("erase", r.Kind);
        Assert.Equal("awaiting_approval", r.Status);
        Assert.Contains(r.Status, PrivacyService.OpenErasureStatuses);
        Assert.Equal(new[] { 42 }, svc.Calls);
    }

    [Fact]
    public async Task A_second_call_returns_the_same_request()
    {
        var svc = new FakeService();
        var first = Body<PrivacyRequestDto>(await Controller(svc, 42).RequestMyErasure());
        var second = Body<PrivacyRequestDto>(await Controller(svc, 42).RequestMyErasure());
        Assert.Equal(first.Id, second.Id);
        Assert.Single(svc.Open);
    }

    [Fact]
    public void Member_id_never_comes_from_the_request()
    {
        // No route, query or body parameter exists through which another member could be named.
        foreach (var name in new[] { nameof(PrivacyController.RequestMyErasure), nameof(PrivacyController.MyErasure) })
            Assert.Empty(typeof(PrivacyController).GetMethod(name)!.GetParameters());
    }

    [Fact]
    public async Task Without_a_member_token_it_answers_401_and_writes_nothing()
    {
        var svc = new FakeService();
        Assert.IsType<UnauthorizedObjectResult>(await Controller(svc, null).RequestMyErasure());
        Assert.IsType<UnauthorizedObjectResult>(await Controller(svc, null).MyErasure());
        Assert.Empty(svc.Calls);
        Assert.NotNull(typeof(PrivacyController).GetCustomAttribute<AuthorizeAttribute>());
        Assert.Null(typeof(PrivacyController).GetMethod(nameof(PrivacyController.RequestMyErasure))!.GetCustomAttribute<AllowAnonymousAttribute>());
        Assert.Equal("auth", typeof(PrivacyController).GetMethod(nameof(PrivacyController.RequestMyErasure))!.GetCustomAttribute<EnableRateLimitingAttribute>()!.PolicyName);
    }

    [Fact]
    public async Task Status_shows_the_open_request_or_null()
    {
        var svc = new FakeService();
        var none = Value(await Controller(svc, 7).MyErasure());
        Assert.Null(none.GetType().GetProperty("request")!.GetValue(none));
        await Controller(svc, 7).RequestMyErasure();
        var some = Value(await Controller(svc, 7).MyErasure());
        Assert.Equal(7, ((PrivacyRequestDto)some.GetType().GetProperty("request")!.GetValue(some)!).MemberId);
    }
}
