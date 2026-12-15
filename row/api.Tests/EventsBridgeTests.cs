using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RotaryApi.Services.Events;

namespace RotaryApi.Tests;

// A stub HttpMessageHandler stands in for Events; nothing here touches a database or the network.
public partial class EventsBridgeTests
{
    private const string Org = "0b6f2f5e-1d2c-4c41-9d55-2a0f4a1c7e10";

    private sealed class Stub(Func<HttpRequestMessage, int, CancellationToken, Task<HttpResponseMessage>> answer) : HttpMessageHandler
    {
        public List<HttpRequestMessage> Requests { get; } = new();
        public List<string?> Auth { get; } = new();
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Requests.Add(request);
            Auth.Add(request.Headers.Authorization?.ToString());
            return answer(request, Requests.Count, ct);
        }
    }

    private static HttpResponseMessage Json(HttpStatusCode code, string body = "{\"ok\":true,\"data\":{}}") =>
        new(code) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private sealed class FakeIdentity : IEventsIdentityClient
    {
        public int Exchanges, OrgsCreated;
        public bool FailExchange;
        public List<string> OrgNames { get; } = new();
        public List<(string UserId, bool Grant)> PlatformAdmins { get; } = new();
        public Task<EventsToken> ExchangeAsync(EventsExternalUser user, CancellationToken ct)
        {
            Exchanges++;
            if (FailExchange) throw new EventsException(500, "BOOM", "exchange failed");
            return Task.FromResult(new EventsToken($"tok-{Exchanges}", DateTimeOffset.UtcNow.AddMinutes(15), "u-" + user.ExternalId));
        }
        public async Task<string> CreateOrgAsync(string name, string externalRef, CancellationToken ct)
        {
            Interlocked.Increment(ref OrgsCreated);
            lock (OrgNames) OrgNames.Add(name + "|" + externalRef);
            await Task.Delay(20, ct); // widen the race window for the concurrency test
            return Org;
        }
        public bool LastSuperAdmin;
        public Task SetPlatformAdminAsync(string userId, bool grant, CancellationToken ct)
        {
            if (!grant && LastSuperAdmin) throw new EventsException(409, "LAST_SUPER_ADMIN", "last super admin");
            PlatformAdmins.Add((userId, grant));
            return Task.CompletedTask;
        }
        public Task<IReadOnlyList<EventsMembership>> ListMembershipsAsync(string orgId, CancellationToken ct) =>
            Task.FromResult<IReadOnlyList<EventsMembership>>([]);
        public Task SetMembershipAsync(string orgId, string userId, string role, CancellationToken ct) => Task.CompletedTask;
        public Task RemoveMembershipAsync(string orgId, string userId, string role, CancellationToken ct) => Task.CompletedTask;
    }

    private static readonly IConfiguration Config = new ConfigurationBuilder().Build();

    private sealed class Tokens(IEventsIdentityClient id) : EventsTokenService(id, new MemoryCache(new MemoryCacheOptions()), Config)
    {
        protected override Task<EventsExternalUser?> LoadUserAsync(int rowUserId) =>
            Task.FromResult<EventsExternalUser?>(new(rowUserId.ToString(), "a@example.org", null, "A"));
        protected override Task<string?> LoadUserLinkAsync(int rowUserId) => Task.FromResult<string?>(null);
        protected override Task SaveUserLinkAsync(int rowUserId, string eventsUserId) => Task.CompletedTask;
    }

    private sealed class Links(IEventsIdentityClient id, EventsTokenService t, bool reach, bool use = true, bool superAdmin = false)
        : EventsLinkService(id, t, Config)
    {
        public override Task<bool> CanReachOrgAsync(int memberId, string eventsOrgId) => Task.FromResult(reach);
        public override Task<bool> CanUseEventsAsync(int memberId) => Task.FromResult(use);
        public override Task<bool> IsSuperAdminAsync(int memberId) => Task.FromResult(superAdmin);
    }

    private sealed class Logs : ILogger<EventsBridge>
    {
        public List<string> Lines { get; } = new();
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel l, EventId e, TState s, Exception? ex, Func<TState, Exception?, string> f) =>
            Lines.Add(f(s, ex) + ex);
    }

    private sealed record Rig(EventsBridge Bridge, Stub Stub, FakeIdentity Identity, Logs Logs);

    private static Rig Make(Func<HttpRequestMessage, int, CancellationToken, Task<HttpResponseMessage>> answer,
        bool enabled = true, int timeout = 30, bool reachOrg = true, bool payments = false, bool useEvents = true,
        bool superAdmin = false)
    {
        var stub = new Stub(answer);
        var identity = new FakeIdentity();
        var tokens = new Tokens(identity);
        var logs = new Logs();
        var opt = Options.Create(new EventsOptions
            { Enabled = enabled, BaseUrl = "https://events.test", TimeoutSeconds = timeout, PaymentsEnabled = payments });
        var bridge = new EventsBridge(new HttpClient(stub), opt, tokens, new Links(identity, tokens, reachOrg, useEvents, superAdmin), logs)
            { RetryDelay = () => TimeSpan.Zero };
        return new Rig(bridge, stub, identity, logs);
    }

    private static DefaultHttpContext Ctx(string method, string? body = null, string? auth = "Bearer row-jwt")
    {
        var ctx = new DefaultHttpContext { RequestServices = new ServiceCollection().BuildServiceProvider() };
        ctx.Request.Method = method;
        ctx.Request.QueryString = new QueryString("?page=2");
        if (auth != null) ctx.Request.Headers.Authorization = auth;
        ctx.Request.Headers.Cookie = "row=secret";
        if (body != null)
        {
            var bytes = Encoding.UTF8.GetBytes(body);
            ctx.Request.Body = new MemoryStream(bytes);
            ctx.Request.ContentLength = bytes.Length;
            ctx.Request.ContentType = "application/json";
        }
        ctx.Response.Body = new MemoryStream();
        return ctx;
    }

    private static string ErrorCode(HttpContext ctx)
    {
        ctx.Response.Body.Position = 0;
        return JsonDocument.Parse(ctx.Response.Body).RootElement.GetProperty("error").GetProperty("code").GetString()!;
    }

    [Theory]
    [InlineData("platform/deleted-events", true, 200)]   // the recycle bin does not need the payments flag
    [InlineData("platform/deleted-events", false, 403)]
    [InlineData("approvals", true, 200)]
    [InlineData("approvals", false, 403)]
    [InlineData("platform/fee-rules", true, 403)]        // money stays shut with the flag off
    public async Task Super_admin_reaches_the_recycle_bin_with_payments_off(string path, bool superAdmin, int expected)
    {
        var rig = Make((_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{}") }), superAdmin: superAdmin);
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, path, 7);
        Assert.Equal(expected, ctx.Response.StatusCode);
    }

    [Fact]
    public async Task Allowed_route_is_forwarded_with_the_events_token_and_without_row_credentials()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK, "{\"ok\":true,\"data\":[1]}")));
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "events/abc/registrations", 7);

        Assert.Equal(200, ctx.Response.StatusCode);
        var req = Assert.Single(rig.Stub.Requests);
        Assert.Equal("https://events.test/api/v1/events/abc/registrations?page=2", req.RequestUri!.ToString());
        Assert.Equal("Bearer tok-1", rig.Stub.Auth[0]);
        Assert.False(req.Headers.Contains("Cookie"));
        ctx.Response.Body.Position = 0;
        Assert.Equal("{\"ok\":true,\"data\":[1]}", new StreamReader(ctx.Response.Body).ReadToEnd());
    }

    [Theory]
    [InlineData("platform/settings")]
    [InlineData("dev/seed")]
    [InlineData("impersonation/start")]
    [InlineData("panel/auth/login")]
    [InlineData("auth/login")]
    [InlineData("payments/webhooks/razorpay")]
    [InlineData("webhooks/x")]
    [InlineData("integrations/clients/token-exchange")]
    [InlineData("finance/instamojo-archive/list")]
    [InlineData("finance/reports")]
    [InlineData("events/abc/wallet")]
    [InlineData("events/abc/payments")]
    [InlineData("events/abc/finance/settlements")]
    [InlineData("events/abc/refunds")]
    [InlineData("events/abc/kiosk")]
    [InlineData("events/abc/registrations/r1/cash")]
    [InlineData("me/wallets")]
    [InlineData("gate/vendor/charge")]
    [InlineData("events/abc/messaging/whatsapp-templates")]
    [InlineData("orgs")]
    [InlineData("orgs/" + Org + "/event-groups/g/wallet")]
    [InlineData("orgs/" + Org + "/provision-login")]
    [InlineData("events/../platform/x")]
    [InlineData("events/a%2F..%2Fplatform")]
    [InlineData("dashboard/x")]
    [InlineData("qr")]
    [InlineData("qr/tok/extra")]
    [InlineData("company-documents/" + Org)]
    [InlineData("company-documents/not-a-guid/gst")]
    public async Task Blocked_routes_answer_403_and_never_reach_events(string path)
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, path, 7);
        Assert.Equal(403, ctx.Response.StatusCode);
        Assert.Equal("EVENTS_ROUTE_BLOCKED", ErrorCode(ctx));
        Assert.Empty(rig.Stub.Requests);
    }

    [Theory]
    [InlineData("events", "POST", true)]
    [InlineData("me/registrations", "GET", true)]
    [InlineData("exhibitor/companies/c1/documents", "POST", true)]
    [InlineData("exhibitor/dashboard", "GET", false)]
    [InlineData("orgs/" + Org, "GET", true)]
    [InlineData("orgs/" + Org, "PUT", false)]
    [InlineData("orgs/" + Org + "/staff", "POST", true)]
    [InlineData("gate/scan", "POST", true)]
    [InlineData("public/events/x", "GET", false)] // public only through the anonymous bridge
    [InlineData("qr/AbC123", "GET", true)]
    [InlineData("qr/AbC123", "POST", false)]
    [InlineData("dashboard", "GET", true)]
    [InlineData("dashboard/export", "GET", true)]
    [InlineData("dashboard", "POST", false)]
    [InlineData("company-documents/" + Org + "/gst", "GET", true)]
    [InlineData("company-documents/" + Org + "/gst", "DELETE", false)]
    public void Route_rules(string path, string method, bool allowed) =>
        Assert.Equal(allowed, EventsRoutes.Check(path, method, isPublic: false).Allowed);

    [Theory]
    // Owner: every Events page is hosted in ROW, so the routes those pages call must pass; money stays blocked.
    [InlineData("public/events", true)]
    [InlineData("public/events/gala-2026", true)]
    [InlineData("public/events/gala-2026/form/evaluate", true)]
    [InlineData("public/events/gala-2026/registrations", true)]
    [InlineData("public/events/gala-2026/uploads", true)]
    [InlineData("public/captcha", true)]
    [InlineData("public/contact", true)]
    [InlineData("public/badge-page", true)]
    [InlineData("public/badge-page/badge.png", true)]
    [InlineData("public/badge-files/tok/badge.pdf", true)]
    [InlineData("public/badges/lookup", true)]
    [InlineData("public/wallet/abc", false)]
    [InlineData("public/wallet/top-ups", false)]
    [InlineData("public/registrations/r/payment", false)]
    [InlineData("public/registrations/r/payments", false)]
    [InlineData("public/registrations/r/pay-at-venue", false)]
    [InlineData("public/payments/p/razorpay/verify", false)]
    [InlineData("public/invoices/p/invoice.pdf", false)]
    [InlineData("public/vendor-onboarding/submit", false)]
    [InlineData("events/x", false)]
    public void Public_route_rules(string path, bool allowed) =>
        Assert.Equal(allowed, EventsRoutes.Check(path, "POST", isPublic: true).Allowed);

    // ── Events:PaymentsEnabled (plan E8) ─────────────────────────────────────────────────────────────────────────────

    public static TheoryData<string, string> MoneyRouteSamples()
    {
        var data = new TheoryData<string, string>();
        foreach (var r in EventsRoutes.MoneyRoutes)
        {
            var p = r.Split(' ');
            data.Add(p[0], p[1].Replace("{id}", Org));
        }
        return data;
    }

    [Theory]
    [MemberData(nameof(MoneyRouteSamples))]
    public void Money_routes_are_blocked_with_the_flag_off_and_pass_with_it_on(string method, string path)
    {
        Assert.False(EventsRoutes.Check(path, method, isPublic: false).Allowed);
        Assert.True(EventsRoutes.Check(path, method, isPublic: false, paymentsEnabled: true).Allowed);
        Assert.False(EventsRoutes.Check(path, method, isPublic: true, paymentsEnabled: true).Allowed);
    }

    [Fact]
    public void Group_wallet_keeps_the_org_link_check()
    {
        var r = EventsRoutes.Check("orgs/" + Org + "/event-groups/" + Org + "/wallet/summary", "GET", false, paymentsEnabled: true);
        Assert.Equal(Org, r.OrgId);
    }

    [Theory]
    [InlineData("GET", true, false, true)]    // ROW SuperAdmin reads the recycle bin, payments off
    [InlineData("GET", false, false, false)]  // anyone else: blocked
    [InlineData("GET", true, true, false)]    // never on the public side
    [InlineData("DELETE", true, false, false)] // read only
    public void Recycle_bin_list_is_super_admin_read_only(string method, bool superAdmin, bool isPublic, bool allowed) =>
        Assert.Equal(allowed, EventsRoutes.Check("platform/deleted-events", method, isPublic, superAdmin: superAdmin).Allowed);

    [Theory]
    [InlineData("GET", "approvals", false, true)]
    [InlineData("POST", "approvals/go_live/" + Org + "/approve", false, true)]
    [InlineData("POST", "approvals/go_live/" + Org + "/reject", false, true)]
    [InlineData("POST", "approvals/refund/" + Org + "/approve", false, false)]
    [InlineData("POST", "approvals/refund/" + Org + "/approve", true, true)]
    [InlineData("POST", "approvals/fund_transfer/" + Org + "/approve", true, false)]
    [InlineData("POST", "approvals/bank_account/" + Org + "/approve", true, false)]
    public void Approvals_are_for_super_admins_and_the_kinds_row_uses(string method, string path, bool payments, bool allowed)
    {
        Assert.Equal(allowed, EventsRoutes.Check(path, method, isPublic: false, paymentsEnabled: payments, superAdmin: true).Allowed);
        Assert.False(EventsRoutes.Check(path, method, isPublic: false, paymentsEnabled: payments).Allowed);
        Assert.False(EventsRoutes.Check(path, method, isPublic: true, paymentsEnabled: payments, signedIn: true, superAdmin: true).Allowed);
    }

    [Theory]
    [InlineData("GET", "platform/payments/review")]
    [InlineData("POST", "platform/payments/" + Org + "/refunds")]
    [InlineData("GET", "platform/fee-rules")]
    [InlineData("GET", "platform/route-accounts")]
    [InlineData("GET", "dev/route-accounts")]
    [InlineData("GET", "events/" + Org + "/payments/" + Org + "/route-transfers")]
    [InlineData("POST", "events/" + Org + "/payments")]
    [InlineData("GET", "events/not-a-guid/payments")]
    [InlineData("GET", "events/" + Org + "/payments/extra")]
    [InlineData("GET", "events/" + Org + "/finance/settlements")]
    [InlineData("POST", "events/" + Org + "/finance/settlements/sync")]
    [InlineData("GET", "events/" + Org + "/finance/transfers")]
    [InlineData("POST", "events/" + Org + "/finance/early-payout")]
    [InlineData("GET", "events/" + Org + "/finance/payout-account")]
    [InlineData("POST", "events/" + Org + "/finance/payout-account/reveal")]
    [InlineData("GET", "events/" + Org + "/wallet/settlements")]
    [InlineData("GET", "orgs/" + Org + "/event-groups/" + Org + "/wallet/settlements")]
    [InlineData("GET", "events/" + Org + "/payment-settings")]
    [InlineData("POST", "events/" + Org + "/registrations/" + Org + "/pay-at-venue")]
    [InlineData("GET", "events/" + Org + "/razorpay/orders")]
    [InlineData("GET", "events/" + Org + "/cashfree/x")]
    [InlineData("GET", "finance/instamojo-archive/list")]
    [InlineData("POST", "finance/settlements/sync")]
    [InlineData("GET", "finance/reconciliation/uploads")]
    [InlineData("GET", "finance/transfers")]
    [InlineData("GET", "finance/reports")]
    [InlineData("POST", "payments/webhooks/razorpay")]
    [InlineData("POST", "webhooks/stripe")]
    [InlineData("GET", "me/wallets/" + Org + "/top-ups/quote")]
    [InlineData("POST", "me/wallets/" + Org + "/top-ups")]
    [InlineData("GET", "events/" + Org + "/messaging/whatsapp-templates")]
    [InlineData("POST", "events/" + Org + "/kiosk/registrations/" + Org + "/cash/../../payments")]
    public async Task Always_blocked_money_routes_stay_403_with_the_flag_on(string method, string path)
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), payments: true);
        var ctx = Ctx(method);
        await rig.Bridge.ForwardAsync(ctx, path, 7);
        Assert.Equal(403, ctx.Response.StatusCode);
        Assert.Equal("EVENTS_ROUTE_BLOCKED", ErrorCode(ctx));
        Assert.Empty(rig.Stub.Requests);
    }

    [Theory]
    [InlineData("public/payments/p/razorpay/verify")]
    [InlineData("public/registrations/r/payment")]
    [InlineData("public/registrations/r/payments")]
    [InlineData("public/invoices/" + Org + "/invoice.pdf")]
    [InlineData("public/registrations/" + Org + "/payments/" + Org + "/invoice.pdf")]
    [InlineData("public/wallet/top-ups")]
    [InlineData("public/vendor-onboarding/submit")]
    public void Public_money_routes_stay_blocked_with_the_flag_on(string path)
    {
        Assert.False(EventsRoutes.Check(path, "POST", isPublic: true, paymentsEnabled: true).Allowed);
        Assert.False(EventsRoutes.Check(path, "GET", isPublic: true, paymentsEnabled: true).Allowed);
    }

    [Fact]
    public async Task Flag_decides_whether_a_money_route_reaches_events()
    {
        var path = "events/" + Org + "/finance/statement";
        var off = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        var ctxOff = Ctx("GET");
        await off.Bridge.ForwardAsync(ctxOff, path, 7);
        Assert.Equal(403, ctxOff.Response.StatusCode);
        Assert.Empty(off.Stub.Requests);

        var on = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), payments: true);
        var ctxOn = Ctx("GET");
        await on.Bridge.ForwardAsync(ctxOn, path, 7);
        Assert.Equal(200, ctxOn.Response.StatusCode);
        Assert.Single(on.Stub.Requests);
    }

    [Fact]
    public void Read_like_public_posts_use_the_read_rate_limit()
    {
        var action = typeof(RotaryApi.Controllers.EventsBridgeController).GetMethod("PublicReadPost")!;
        var policy = action.GetCustomAttributes(typeof(Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute), false)
            .Cast<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>().Single().PolicyName;
        Assert.Equal("public-read", policy);
        var routes = action.GetCustomAttributes(typeof(Microsoft.AspNetCore.Mvc.HttpPostAttribute), false)
            .Cast<Microsoft.AspNetCore.Mvc.HttpPostAttribute>().Select(a => a.Template).ToList();
        Assert.Contains("api/events/public/events/{slug}/form/evaluate", routes);
        Assert.Contains("api/events/public/badges/lookup", routes);
    }

    // The badge, invitation and preview tokens travel only in these headers: dropping one broke /badge and invite links.
    [Theory]
    [InlineData("public/badge-page", "POST", "X-Badge-Link")]
    [InlineData("public/events/qa02/form", "GET", "X-Invite-Token")]
    [InlineData("public/events/qa02", "GET", "X-Preview-Token")]
    public async Task Public_page_tokens_reach_events(string path, string method, string header)
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        var ctx = Ctx(method, auth: null);
        ctx.Request.Headers[header] = "tok-abc";
        await rig.Bridge.ForwardAsync(ctx, path, null, isPublic: true);

        var req = Assert.Single(rig.Stub.Requests);
        Assert.Equal("tok-abc", Assert.Single(req.Headers.GetValues(header)));
    }

    // CCT session controls read the passkey only from this header: dropping it refused every start and delete.
    [Fact]
    public async Task Cct_passkey_reaches_events()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        var ctx = Ctx("DELETE");
        ctx.Request.Headers["X-Cct-Passkey"] = "pk-1";
        await rig.Bridge.ForwardAsync(ctx, $"events/{Guid.NewGuid()}/cct/sessions/{Guid.NewGuid()}", 7);

        var req = Assert.Single(rig.Stub.Requests);
        Assert.Equal("pk-1", Assert.Single(req.Headers.GetValues("X-Cct-Passkey")));
    }

    [Fact]
    public async Task Kill_switch_answers_503()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), enabled: false);
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "events", 7);
        Assert.Equal(503, ctx.Response.StatusCode);
        Assert.Equal("EVENTS_UNAVAILABLE", ErrorCode(ctx));
        Assert.Empty(rig.Stub.Requests);
    }

    [Fact]
    public async Task Timeout_answers_503_events_unavailable()
    {
        var rig = Make(async (_, _, ct) => { await Task.Delay(Timeout.Infinite, ct); return Json(HttpStatusCode.OK); }, timeout: 1);
        var ctx = Ctx("POST", "{}");
        await rig.Bridge.ForwardAsync(ctx, "events", 7);
        Assert.Equal(503, ctx.Response.StatusCode);
        Assert.Equal("EVENTS_UNAVAILABLE", ErrorCode(ctx));
    }

    [Fact]
    public async Task Get_is_retried_once_after_a_network_failure()
    {
        var rig = Make((_, n, _) => n == 1 ? throw new HttpRequestException("down") : Task.FromResult(Json(HttpStatusCode.OK)));
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "events", 7);
        Assert.Equal(200, ctx.Response.StatusCode);
        Assert.Equal(2, rig.Stub.Requests.Count);
    }

    [Fact]
    public async Task Get_is_retried_only_once()
    {
        var rig = Make((_, _, _) => throw new HttpRequestException("down"));
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "events", 7);
        Assert.Equal(503, ctx.Response.StatusCode);
        Assert.Equal(2, rig.Stub.Requests.Count);
    }

    [Fact]
    public async Task Post_is_never_retried()
    {
        var rig = Make((_, _, _) => throw new HttpRequestException("down"));
        var ctx = Ctx("POST", "{\"name\":\"x\"}");
        await rig.Bridge.ForwardAsync(ctx, "events", 7);
        Assert.Equal(503, ctx.Response.StatusCode);
        Assert.Single(rig.Stub.Requests);

        var rig2 = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.ServiceUnavailable)));
        var ctx2 = Ctx("POST", "{}");
        await rig2.Bridge.ForwardAsync(ctx2, "events", 7);
        Assert.Equal(503, ctx2.Response.StatusCode);
        Assert.Single(rig2.Stub.Requests);
    }

    [Fact]
    public async Task Token_is_cached_and_exchanged_again_once_after_a_401()
    {
        var rig = Make((r, _, _) => Task.FromResult(Json(r.Headers.Authorization!.Parameter == "tok-1" && r.RequestUri!.AbsolutePath.EndsWith("/me/events")
            ? HttpStatusCode.Unauthorized : HttpStatusCode.OK)));

        await rig.Bridge.ForwardAsync(Ctx("GET"), "events", 7);
        await rig.Bridge.ForwardAsync(Ctx("GET"), "events", 7);
        Assert.Equal(1, rig.Identity.Exchanges); // cached

        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "me/events", 7); // tok-1 refused -> drop, exchange, resend once
        Assert.Equal(200, ctx.Response.StatusCode);
        Assert.Equal(2, rig.Identity.Exchanges);
        Assert.Equal(new[] { "Bearer tok-1", "Bearer tok-1", "Bearer tok-1", "Bearer tok-2" }, rig.Stub.Auth);
    }

    [Fact]
    public async Task A_401_is_resent_only_once()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.Unauthorized)));
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "events", 7);
        Assert.Equal(502, ctx.Response.StatusCode); // never 401: that signs the user out of ROW
        Assert.Equal("EVENTS_AUTH_FAILED", ErrorCode(ctx));
        Assert.Equal(2, rig.Stub.Requests.Count);
        Assert.Equal(2, rig.Identity.Exchanges);
    }

    [Fact]
    public async Task Org_route_needs_a_link_the_caller_can_reach()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), reachOrg: false);
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "orgs/" + Org + "/staff", 7);
        Assert.Equal(403, ctx.Response.StatusCode);
        Assert.Equal("EVENTS_ORG_NOT_LINKED", ErrorCode(ctx));
        Assert.Empty(rig.Stub.Requests);
    }

    [Fact]
    public void Club_admin_of_club_A_cannot_reach_club_B_org()
    {
        var adminOfA = new EventsCallerScope(new HashSet<int> { 100 }, new HashSet<int> { 10 }, new HashSet<int>());
        var clubA = new EventsOrgLink("club", 100, Org, true, 10);
        var clubB = new EventsOrgLink("club", 101, Org, true, 10);
        Assert.True(EventsLinkService.CanReach(clubA, adminOfA));
        Assert.False(EventsLinkService.CanReach(clubB, adminOfA));
        Assert.True(EventsLinkService.CanReach(new EventsOrgLink("district", 10, Org, true, null), adminOfA));
        Assert.False(EventsLinkService.CanReach(new EventsOrgLink("district", 20, Org, true, null), adminOfA));
        Assert.False(EventsLinkService.CanReach(clubA with { Enabled = false }, adminOfA));

        var districtAllClubs = new EventsCallerScope(new HashSet<int>(), new HashSet<int> { 10 }, new HashSet<int> { 10 });
        Assert.True(EventsLinkService.CanReach(clubB, districtAllClubs));
    }

    [Fact]
    public async Task Logs_hold_no_token()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        await rig.Bridge.ForwardAsync(Ctx("POST", "{\"email\":\"guest@example.org\"}"), "events/abc/registrations", 7);
        var all = string.Join("\n", rig.Logs.Lines);
        Assert.Contains("events/abc/registrations", all);
        Assert.DoesNotContain("tok-1", all);
        Assert.DoesNotContain("Bearer", all);
        Assert.DoesNotContain("guest@example.org", all);
        Assert.DoesNotContain("page=2", all); // query strings can carry names and emails
    }

    [Theory]
    [InlineData("+91 98200-12345", "+919820012345")]
    [InlineData("+1 (415) 555-0100", "+14155550100")]
    [InlineData("9820012345", null)]   // local format: Events would refuse the whole exchange
    [InlineData("022 2345 6789", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void Only_e164_phones_go_to_events(string? raw, string? expected) =>
        Assert.Equal(expected, EventsTokenService.CleanPhone(raw));

    [Theory]
    [InlineData(" a@example.org ", "a@example.org")]
    [InlineData("not-an-email", null)]
    [InlineData("@example.org", null)]
    [InlineData(null, null)]
    public void Only_plausible_emails_go_to_events(string? raw, string? expected) =>
        Assert.Equal(expected, EventsTokenService.CleanEmail(raw));

    [Fact]
    public void Signature_matches_the_events_fixed_vector()
    {
        // ts, nonce, METHOD, pathAndQuery (leading slash, query included) and body joined by newlines; "" body when none.
        // Vectors computed independently (Python hmac): secret "test-secret", ts 1764547200, nonce "nonce-0123456789abcdef".
        Assert.Equal("1aa52322254c66d0f0b967c1bb9287871e1adbf9e90eef685ea586fc82083af4", EventsIdentityClient.Sign("test-secret",
            "1764547200", "nonce-0123456789abcdef", "post", "/api/v1/integrations/clients/orgs/" + Org + "/memberships/u1?role=org_admin", ""));
        Assert.Equal("04382db2d394d5478c3a7f9fecafe984976ea2e08d760bbe8254ba6fb9f2af9b", EventsIdentityClient.Sign("test-secret",
            "1764547200", "nonce-0123456789abcdef", "PUT", "/api/v1/integrations/clients/platform-admins/u1", "{\"role\":\"org_admin\"}"));
    }

    [Fact]
    public async Task Identity_calls_are_signed_with_hmac_over_timestamp_method_path_and_body()
    {
        string? body = null;
        var stub = new Stub(async (r, _, _) =>
        {
            body = await r.Content!.ReadAsStringAsync();
            return Json(HttpStatusCode.OK, "{\"ok\":true,\"data\":{\"accessToken\":\"t\",\"expiresAt\":\"2030-01-01T00:00:00Z\",\"userId\":\"u1\"}}");
        });
        var client = new EventsIdentityClient(new HttpClient(stub), Options.Create(new EventsOptions
            { Enabled = true, BaseUrl = "https://events.test/", ClientId = "row", ClientSecret = "test-secret" }));

        var token = await client.ExchangeAsync(new EventsExternalUser("7", "a@example.org", "123", "A"), CancellationToken.None);

        var req = Assert.Single(stub.Requests);
        Assert.Equal("https://events.test/api/v1/integrations/clients/token-exchange", req.RequestUri!.ToString());
        Assert.Equal("row", req.Headers.GetValues("X-Client-Id").Single());
        var ts = req.Headers.GetValues("X-Timestamp").Single();
        var nonce = req.Headers.GetValues("X-Nonce").Single();
        Assert.Equal(32, nonce.Length);
        Assert.Equal(EventsIdentityClient.Sign("test-secret", ts, nonce, "POST", "/api/v1/integrations/clients/token-exchange", body!),
            req.Headers.GetValues("X-Signature").Single());
        Assert.Contains("\"externalId\":\"7\"", body);
        Assert.Equal("t", token.AccessToken);
        Assert.Equal("u1", token.UserId);
        Assert.Null(req.Headers.Authorization);
    }

    [Theory]
    [InlineData("district", "DG", "org_admin")]
    [InlineData("district", "DGE", "org_admin")]
    [InlineData("district", "District Secretary", "org_admin")]
    [InlineData("district", "District Admin", "org_admin")]
    [InlineData("district", "District Treasurer", "accountant")]
    [InlineData("club", "Club President", "org_admin")]
    [InlineData("club", "Club Secretary", "org_admin")]
    [InlineData("club", "Club Admin", "org_admin")]
    [InlineData("club", "Club Treasurer", "accountant")]
    [InlineData("club", "DG", null)]
    [InlineData("district", "Club President", null)]
    [InlineData("club", "Club Member", null)]
    public void Role_mapping(string scope, string office, string? role) => Assert.Equal(role, EventsRoleMap.Map(scope, office));

    [Fact]
    public void Role_sync_sets_missing_and_removes_stale_synced_roles_only()
    {
        var (set, remove) = EventsRoleMap.Diff(
            [new("u1", "org_admin"), new("u2", "accountant")],
            [new("u1", "org_admin"), new("u3", "org_admin"), new("u4", "scanner")]);
        Assert.Equal([new EventsMembership("u2", "accountant")], set);
        Assert.Equal([new EventsMembership("u3", "org_admin")], remove); // scanner volunteers are not ROW-synced
    }

    [Fact]
    public async Task Super_admin_is_never_granted()
    {
        var client = new EventsIdentityClient(new HttpClient(new Stub((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)))),
            Options.Create(new EventsOptions { Enabled = true, BaseUrl = "https://events.test" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => client.SetMembershipAsync(Org, "u1", "super_admin", CancellationToken.None));
    }

    // ── Nightly role re-sync ────────────────────────────────────────────────────────────────────────────────────────

    private sealed class SyncLinks(IEventsIdentityClient id, EventsTokenService t) : EventsLinkService(id, t, Config)
    {
        public List<int> Synced { get; } = new();
        public override Task<List<(string ScopeType, int ScopeId, string EventsOrgId, bool ModuleOn)>> EnabledLinksAsync() =>
            Task.FromResult(new List<(string, int, string, bool)> { ("district", 1, "o1", true), ("club", 2, "o2", true), ("club", 3, "o3", true) });
        public override Task<EventsSyncResult> SyncPlatformAdminsAsync(bool grantOn, CancellationToken ct) =>
            Task.FromResult(new EventsSyncResult(0, 0));
        public override Task<EventsSyncResult> SyncRolesAsync(string scopeType, int scopeId, string orgId, CancellationToken ct)
        {
            Synced.Add(scopeId);
            return scopeId == 2
                ? Task.FromException<EventsSyncResult>(new EventsException(500, "BOOM", "member a@example.org failed"))
                : Task.FromResult(new EventsSyncResult(2, 1));
        }
    }

    private sealed class GrantLinks(IEventsIdentityClient id, EventsTokenService t) : EventsLinkService(id, t, Config)
    {
        public int Syncs { get; private set; }
        public override Task<bool> IsSuperAdminAsync(int memberId) => Task.FromResult(memberId == 1);
        public override Task<EventsSyncResult> SyncPlatformAdminsAsync(bool grantOn, CancellationToken ct)
        {
            Syncs++;
            return Task.FromResult(new EventsSyncResult(1, 0));
        }
    }

    [Theory]
    [InlineData(1, true, 1)]   // SuperAdmin opening Events: granted now
    [InlineData(2, true, 0)]   // anyone else: nothing
    [InlineData(1, false, 0)]  // Events:GrantSuperAdmin off: nothing
    public async Task Super_admin_is_granted_when_opening_events(int memberId, bool grantOn, int syncs)
    {
        var identity = new FakeIdentity();
        var links = new GrantLinks(identity, new Tokens(identity));
        await links.EnsureSuperAdminGrantedAsync(memberId, grantOn, CancellationToken.None);
        Assert.Equal(syncs, links.Syncs);
    }

    private sealed class ListLogs : ILogger
    {
        public List<string> Lines { get; } = new();
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel l, EventId e, TState s, Exception? ex, Func<TState, Exception?, string> f) =>
            Lines.Add(f(s, ex) + ex);
    }

    [Fact]
    public async Task Nightly_resync_survives_one_org_failing_and_logs_counts_only()
    {
        var identity = new FakeIdentity();
        var links = new SyncLinks(identity, new Tokens(identity));
        var logs = new ListLogs();
        var run = await EventsRoleSyncBackgroundService.RunOnceAsync(links, logs, CancellationToken.None);

        Assert.Equal([1, 2, 3], links.Synced);
        Assert.Equal(new EventsRoleSyncRun(3, 1, 4, 2), run);
        Assert.DoesNotContain(logs.Lines, l => l.Contains("@"));
    }

    // ── Calendar (plan phase 7) ──────────────────────────────────────────────────────────────────────────────────────

    private sealed class Calendar(HttpClient http, bool enabled, string? orgId) : EventsCalendarService(
        http, Options.Create(new EventsOptions { Enabled = enabled, BaseUrl = "https://events.test" }),
        new MemoryCache(new MemoryCacheOptions()), Config, Microsoft.Extensions.Logging.Abstractions.NullLogger<EventsCalendarService>.Instance)
    {
        protected override Task<string?> EnabledOrgIdAsync(string scopeType, int scopeId) => Task.FromResult(orgId);
    }

    private static readonly DateTime Dec1 = new(2026, 12, 1), Dec31 = new(2026, 12, 31, 23, 59, 59);

    private static Calendar MakeCalendar(Stub stub, bool enabled = true, string? orgId = Org) =>
        new(new HttpClient(stub), enabled, orgId);

    [Fact]
    public async Task Calendar_reads_the_org_public_list_once_with_venues_and_links_to_row()
    {
        var stub = new Stub((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK, "{\"ok\":true,\"data\":[" +
            "{\"slug\":\"gala\",\"name\":\"Gala\",\"startsOn\":\"2026-12-20\",\"endsOn\":\"2026-12-21\",\"venue\":\"Taj Hall\",\"city\":\"Thane\"}," +
            "{\"slug\":\"jan\",\"name\":\"January\",\"startsOn\":\"2027-01-10\"}]}")));
        var cal = MakeCalendar(stub);
        var items = await cal.ForScopeAsync(7, "club", 5, Dec1, Dec31, CancellationToken.None);
        await cal.ForScopeAsync(8, "club", 5, Dec1, Dec31, CancellationToken.None); // another member: same cached org list

        var e = Assert.Single(items);
        Assert.Equal(("Gala", "2026-12-20", "2026-12-21", "Taj Hall, Thane", "gala", "events"),
            (e.Title, e.StartsOn, e.EndsOn, e.Venue, e.Slug, e.Source));
        Assert.EndsWith("/e/gala", e.Url);
        Assert.DoesNotContain("events.test", e.Url);
        var call = Assert.Single(stub.Requests);
        Assert.EndsWith("/api/v1/public/events", call.RequestUri!.AbsolutePath);
        Assert.Contains("organizationId=" + Org, call.RequestUri!.Query);
        Assert.Null(stub.Auth[0]);
        Assert.Contains("\"source\":\"events\"", JsonSerializer.Serialize(e, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    }

    [Fact]
    public void Calendar_keeps_an_event_that_spans_into_the_month()
    {
        var items = EventsCalendarService.Merge(
            [new("expo", "Expo", "2026-11-28", "2026-12-02", null, null)], Dec1, Dec31, "https://row.example");
        Assert.Equal("https://row.example/e/expo", Assert.Single(items).Url);
        Assert.Null(items[0].Venue);
    }

    [Fact]
    public async Task A_site_visitor_sees_the_public_events_without_signing_in()
    {
        var stub = new Stub((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK,
            "{\"ok\":true,\"data\":[{\"slug\":\"gala\",\"name\":\"Gala\",\"startsOn\":\"2026-12-20\",\"tagline\":\"Dinner\"}]}")));
        var cal = MakeCalendar(stub);
        var e = Assert.Single(await cal.PublicAsync("club", 5, Dec1, Dec31, CancellationToken.None));
        Assert.Equal("Dinner", e.Tagline);
        Assert.Empty(await cal.ForScopeAsync(0, "club", 5, Dec1, Dec31, CancellationToken.None)); // the app calendar still needs a member
    }

    [Fact]
    public void A_site_shows_an_event_once_and_gives_it_a_steady_number()
    {
        var items = EventsCalendarService.Merge([new("gala", "Gala", "2026-12-20", null, null, null), new("gala-2", "Gala 2", "2026-12-21", null, null, null)],
            Dec1, Dec31, "https://row.example");
        Assert.True(items[0].LinkedFrom([null, "https://row.example/e/gala?ref=site"]));
        Assert.False(items[0].LinkedFrom(["https://row.example/e/gala-2", "https://other.example/gala"]));
        Assert.Equal(items[0].SiteId(), (items[0] with { Title = "Renamed" }).SiteId());
        Assert.NotEqual(items[0].SiteId(), items[1].SiteId());
        Assert.InRange(items[0].SiteId(), 1_500_000_000, 2_099_999_999);
    }

    [Fact]
    public async Task Calendar_is_empty_when_events_is_down()
    {
        var stub = new Stub((_, _, _) => throw new HttpRequestException("down"));
        Assert.Empty(await MakeCalendar(stub).ForScopeAsync(7, "club", 5, Dec1, Dec31, CancellationToken.None));
    }

    [Fact]
    public async Task Calendar_asks_nothing_for_a_not_linked_org_or_when_switched_off()
    {
        var stub = new Stub((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        Assert.Empty(await MakeCalendar(stub, orgId: null).ForScopeAsync(7, "district", 1, Dec1, Dec31, CancellationToken.None));
        Assert.Empty(await MakeCalendar(stub, enabled: false).ForScopeAsync(7, "district", 1, Dec1, Dec31, CancellationToken.None));
        Assert.Empty(stub.Requests);
    }
}
