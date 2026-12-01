using System.Net;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using RotaryApi.Services;
using RotaryApi.Services.Events;

namespace RotaryApi.Tests;

// Events and QR as a ROW module (owner 2026-12-01, plan E12), the public bridge with an optional ROW sign-in, and the
// SuperAdmin-only platform routes. Same fakes as EventsBridgeTests; no database, no network.
public partial class EventsBridgeTests
{
    [Theory]
    [InlineData("/api/events/events/abc", "GET", true)]
    [InlineData("/api/events", "GET", true)]
    [InlineData("/api/events/me/registrations", "POST", true)]
    [InlineData("/api/events-links", "GET", true)]
    [InlineData("/api/events-links/club/5", "PUT", true)]
    [InlineData("/api/events/public/events/gala", "GET", false)] // guests' links keep working
    [InlineData("/api/events/public/events/gala/registrations", "POST", false)]
    [InlineData("/api/health/events", "GET", false)]
    [InlineData("/api/eventsx", "GET", false)]
    public void Feature_events_qr_covers_the_signed_in_bridge_and_links_only(string path, string method, bool gated)
    {
        var f = FeatureGate.Match(path, method);
        Assert.Equal(gated, f?.Key == EventsLinkService.FeatureKey);
        if (gated) Assert.Equal(FeatureGate.Kind.Flagged, f!.Kind); // off: 404 until a SuperAdmin turns it on
    }

    [Theory]
    [InlineData("/events/manage", true)]
    [InlineData("/events/org/" + Org, true)]
    [InlineData("/events/org/" + Org + "/new", true)]
    [InlineData("/events/" + Org, true)]
    [InlineData("/events/" + Org + "/badges", true)]
    [InlineData("/events", false)] // the public site page
    [InlineData("/events/gala-2026", false)]
    [InlineData("/e/gala-2026", false)]
    [InlineData("/register/gala-2026", false)]
    public void Feature_events_qr_hides_only_the_admin_module_pages(string path, bool hidden)
    {
        var f = FeatureGate.All.Single(x => x.Key == EventsLinkService.FeatureKey);
        Assert.Equal(hidden, f.Admin.Any(p => Regex.IsMatch(path, p)));
    }

    [Fact]
    public async Task Module_not_on_for_any_scope_answers_403_and_never_reaches_events()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), useEvents: false);
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "me/registrations", 7);
        Assert.Equal(403, ctx.Response.StatusCode);
        Assert.Equal("EVENTS_MODULE_OFF", ErrorCode(ctx));
        Assert.Empty(rig.Stub.Requests);
    }

    [Fact]
    public void Access_rule_superadmin_all_admins_own_scope_and_module_must_be_on()
    {
        var none = new HashSet<int>();
        var superAdmin = new EventsCallerScope(none, none, none, SuperAdmin: true);
        var clubAdminOf100 = new EventsCallerScope(new HashSet<int> { 100 }, new HashSet<int> { 10 }, none);
        var club100 = new EventsOrgLink("club", 100, Org, true, 10);
        var club101 = new EventsOrgLink("club", 101, Org, true, 10);
        var district20 = new EventsOrgLink("district", 20, Org, true, null);

        Assert.True(EventsLinkService.CanReach(club101, superAdmin));
        Assert.True(EventsLinkService.CanReach(district20, superAdmin));
        Assert.True(EventsLinkService.CanReach(club100, clubAdminOf100));
        Assert.False(EventsLinkService.CanReach(club101, clubAdminOf100));
        // module removed: nobody reaches the org, SuperAdmin included
        Assert.False(EventsLinkService.CanReach(club100 with { ModuleOn = false }, clubAdminOf100));
        Assert.False(EventsLinkService.CanReach(club100 with { ModuleOn = false }, superAdmin));

        Assert.True(EventsLinkService.CanUse(superAdmin, anyScopeModuleOn: false));
        Assert.True(EventsLinkService.CanUse(clubAdminOf100, anyScopeModuleOn: true));
        Assert.False(EventsLinkService.CanUse(clubAdminOf100, anyScopeModuleOn: false));
    }

    private sealed class LinkStore(IEventsIdentityClient id, EventsTokenService t, bool moduleOn) : EventsLinkService(id, t, Config)
    {
        public EventsLinkRow? Row;
        public bool ModuleOn = moduleOn;
        public int Syncs;
        private readonly SemaphoreSlim _lock = new(1, 1);
        public override Task<bool> ModuleOnAsync(string scopeType, int scopeId) => Task.FromResult(ModuleOn);
        public override Task<EventsLinkRow?> StatusAsync(string scopeType, int scopeId) => Task.FromResult(Row);
        protected override async Task<T> WithScopeLockAsync<T>(string scopeType, int scopeId, Func<Task<T>> body)
        {
            await _lock.WaitAsync();
            try { return await body(); }
            finally { _lock.Release(); }
        }
        protected override Task InsertLinkAsync(string scopeType, int scopeId, string orgId, int memberId)
        {
            Row ??= new EventsLinkRow(scopeType, scopeId, "", orgId, true);
            return Task.CompletedTask;
        }
        protected override Task<string?> ScopeNameAsync(string scopeType, int scopeId) => Task.FromResult<string?>("Thane City View");
        protected override Task SetFlagAsync(string scopeType, int scopeId, bool enabled)
        {
            Row = Row! with { Enabled = enabled };
            return Task.CompletedTask;
        }
        public override Task<EventsSyncResult> SyncRolesAsync(string scopeType, int scopeId, string orgId, CancellationToken ct)
        {
            Interlocked.Increment(ref Syncs);
            return Task.FromResult(new EventsSyncResult(0, 0));
        }
    }

    [Fact]
    public async Task Auto_link_creates_one_org_under_concurrent_first_touches()
    {
        var identity = new FakeIdentity();
        var store = new LinkStore(identity, new Tokens(identity), moduleOn: true);

        var rows = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => store.EnsureLinkedAsync(7, "club", 5, CancellationToken.None)));

        Assert.Equal(1, identity.OrgsCreated);
        Assert.All(rows, r => Assert.Equal(Org, r!.EventsOrgId));
        Assert.Equal("Thane City View (ROW club 5)|club:5", Assert.Single(identity.OrgNames)); // unique name, externalRef
        await store.EnsureLinkedAsync(7, "club", 5, CancellationToken.None);
        Assert.Equal(1, identity.OrgsCreated);
    }

    [Fact]
    public async Task Removing_the_module_switches_the_link_off_and_keeps_the_org()
    {
        var identity = new FakeIdentity();
        var store = new LinkStore(identity, new Tokens(identity), moduleOn: false) { Row = new("club", 5, "", Org, true) };
        var row = await store.EnsureLinkedAsync(7, "club", 5, CancellationToken.None);
        Assert.Equal(false, row!.Enabled);
        Assert.Equal(Org, row.EventsOrgId);

        // module off and never linked: nothing is created
        Assert.Null(await new LinkStore(identity, new Tokens(identity), moduleOn: false).EnsureLinkedAsync(7, "club", 6, CancellationToken.None));
        Assert.Equal(0, identity.OrgsCreated);

        store.ModuleOn = true; // module assigned again: the old org is reused
        Assert.Equal(true, (await store.EnsureLinkedAsync(7, "club", 5, CancellationToken.None))!.Enabled);
        Assert.Equal(0, identity.OrgsCreated);
    }

    private sealed class AdminStore(IEventsIdentityClient id, EventsTokenService t, List<int> supers, Dictionary<int, string> granted)
        : EventsLinkService(id, t, Config)
    {
        public Dictionary<int, bool> Marks { get; } = new();
        protected override Task<(List<int> SuperAdmins, Dictionary<int, string> Granted)> PlatformAdminStateAsync() =>
            Task.FromResult((supers, granted));
        protected override Task MarkPlatformAdminAsync(int rowUserId, bool g)
        {
            Marks[rowUserId] = g;
            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task Super_admin_grant_only_when_the_setting_is_on()
    {
        var identity = new FakeIdentity();
        var off = new AdminStore(identity, new Tokens(identity), [1, 2], new());
        Assert.Equal(new EventsSyncResult(0, 0), await off.SyncPlatformAdminsAsync(grantOn: false, CancellationToken.None));
        Assert.Empty(identity.PlatformAdmins);

        var on = new AdminStore(identity, new Tokens(identity), [1, 2], new() { [2] = "u-2", [3] = "u-3" });
        Assert.Equal(new EventsSyncResult(1, 1), await on.SyncPlatformAdminsAsync(grantOn: true, CancellationToken.None));
        Assert.Equal([("u-1", true), ("u-3", false)], identity.PlatformAdmins); // member 3 lost ROW SuperAdmin
        Assert.Equal(new Dictionary<int, bool> { [1] = true, [3] = false }, on.Marks);
    }

    [Fact]
    public async Task Setting_off_revokes_only_grants_row_made_and_last_super_admin_is_not_fatal()
    {
        var identity = new FakeIdentity { LastSuperAdmin = true };
        var store = new AdminStore(identity, new Tokens(identity), [1], new() { [1] = "u-1" });
        Assert.Equal(new EventsSyncResult(0, 0), await store.SyncPlatformAdminsAsync(grantOn: false, CancellationToken.None));
        Assert.Empty(store.Marks); // still marked granted: the next run tries again
    }

    [Fact]
    public async Task Org_membership_never_carries_super_admin_but_the_platform_call_does()
    {
        var stub = new Stub((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        var client = new EventsIdentityClient(new HttpClient(stub),
            Options.Create(new EventsOptions { Enabled = true, BaseUrl = "https://events.test", ClientId = "row", ClientSecret = "s" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => client.SetMembershipAsync(Org, "u1", "super_admin", CancellationToken.None));
        await client.SetPlatformAdminAsync("u1", true, CancellationToken.None);
        await client.SetPlatformAdminAsync("u1", false, CancellationToken.None);
        Assert.Equal(["PUT", "DELETE"], stub.Requests.Select(r => r.Method.Method));
        Assert.All(stub.Requests, r => Assert.Equal("/api/v1/integrations/clients/platform-admins/u1", r.RequestUri!.PathAndQuery));
        var r0 = stub.Requests[0];
        Assert.Equal(EventsIdentityClient.Sign("s", r0.Headers.GetValues("X-Timestamp").Single(), r0.Headers.GetValues("X-Nonce").Single(),
                "PUT", r0.RequestUri!.PathAndQuery, ""),
            r0.Headers.GetValues("X-Signature").Single());
    }

    // ── Public bridge with an optional ROW sign-in ─────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Public_route_stays_anonymous_without_a_sign_in()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), useEvents: false);
        var ctx = Ctx("GET", auth: null);
        await rig.Bridge.ForwardAsync(ctx, "public/events/gala", null, isPublic: true);
        Assert.Equal(200, ctx.Response.StatusCode);
        Assert.Null(Assert.Single(rig.Stub.Auth));
        Assert.Equal(0, rig.Identity.Exchanges);
    }

    [Fact]
    public async Task Public_route_forwards_the_signed_in_members_events_token()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        var ctx = Ctx("POST", "{}");
        await rig.Bridge.ForwardAsync(ctx, "public/events/gala/registrations", 7, isPublic: true);
        Assert.Equal(200, ctx.Response.StatusCode);
        Assert.Equal("Bearer tok-1", Assert.Single(rig.Stub.Auth));
    }

    [Fact]
    public async Task Public_route_falls_back_to_anonymous_when_the_exchange_fails()
    {
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)));
        rig.Identity.FailExchange = true;
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, "public/events/gala", 7, isPublic: true);
        Assert.Equal(200, ctx.Response.StatusCode);
        Assert.Null(Assert.Single(rig.Stub.Auth));
    }

    [Theory]
    [InlineData(false, true, false)] // flag off
    [InlineData(true, false, false)] // not signed in
    [InlineData(true, true, true)]
    public async Task Public_invoice_needs_the_payments_flag_and_a_sign_in(bool payments, bool signedIn, bool forwarded)
    {
        var path = "public/registrations/" + Org + "/payments/" + Org + "/invoice.pdf";
        Assert.Equal(forwarded, EventsRoutes.Check(path, "GET", isPublic: true, payments, signedIn).Allowed);
        Assert.False(EventsRoutes.Check(path, "POST", isPublic: true, true, true).Allowed);
        Assert.False(EventsRoutes.Check("public/registrations/r/payments/" + Org + "/invoice.pdf", "GET", true, true, true).Allowed);

        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), payments: payments);
        var ctx = Ctx("GET");
        await rig.Bridge.ForwardAsync(ctx, path, signedIn ? 7 : null, isPublic: true);
        Assert.Equal(forwarded ? 200 : 403, ctx.Response.StatusCode);
        Assert.Equal(forwarded ? 1 : 0, rig.Stub.Requests.Count);
    }

    // ── Platform routes for ROW SuperAdmins (payments flag on) ─────────────────────────────────────────────────────

    [Theory]
    [InlineData(false, true, false)] // flag off
    [InlineData(true, false, false)] // not a SuperAdmin
    [InlineData(true, true, true)]
    public async Task Platform_routes_need_the_flag_and_a_row_superadmin(bool payments, bool superAdmin, bool forwarded)
    {
        foreach (var (method, path) in new[] { ("POST", "platform/payments/" + Org + "/refunds"),
                     ("POST", "platform/payments/" + Org + "/review/resolve"), ("GET", "platform/fee-rules") })
        {
            var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), payments: payments, superAdmin: superAdmin);
            var ctx = Ctx(method, method == "POST" ? "{}" : null);
            await rig.Bridge.ForwardAsync(ctx, path, 7);
            Assert.Equal(forwarded ? 200 : 403, ctx.Response.StatusCode);
            Assert.Equal(forwarded ? 1 : 0, rig.Stub.Requests.Count);
        }
    }

    [Theory]
    [InlineData("GET", "platform/payments/" + Org + "/refunds")]
    [InlineData("POST", "platform/fee-rules")]
    [InlineData("GET", "platform/settings")]
    [InlineData("POST", "platform/payments/not-a-guid/refunds")]
    [InlineData("POST", "platform/payments/" + Org + "/refunds/extra")]
    [InlineData("GET", "platform/orgs")]
    public async Task Other_platform_routes_stay_blocked_even_for_a_superadmin_with_the_flag(string method, string path)
    {
        Assert.False(EventsRoutes.Check(path, method, isPublic: false, paymentsEnabled: true, superAdmin: true).Allowed);
        var rig = Make((_, _, _) => Task.FromResult(Json(HttpStatusCode.OK)), payments: true, superAdmin: true);
        var ctx = Ctx(method, method == "POST" ? "{}" : null);
        await rig.Bridge.ForwardAsync(ctx, path, 7);
        Assert.Equal(403, ctx.Response.StatusCode);
        Assert.Empty(rig.Stub.Requests);
    }
}
