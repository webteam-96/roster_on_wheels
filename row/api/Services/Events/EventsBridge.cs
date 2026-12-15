using System.Diagnostics;
using Microsoft.Extensions.Options;

namespace RotaryApi.Services.Events;

/// <summary>
/// Which Events routes ROW forwards (plan 2026-12-01 section 5). Default deny: a path must start with an allowed
/// prefix and must not touch a blocked one. Money (payments, finance, wallets, cash, kiosk, refunds) is blocked unless
/// Events:PaymentsEnabled is on, and then only <see cref="MoneyRoutes"/>; WhatsApp is blocked always (ROW: no WhatsApp).
/// </summary>
public static class EventsRoutes
{
    public sealed record Result(bool Allowed, string? OrgId);

    private static readonly HashSet<string> Allowed = new(StringComparer.OrdinalIgnoreCase)
        { "events", "me", "exhibitor", "visitor", "referrals", "gate", "registration-files", "media", "orgs",
          "qr", "dashboard", "company-documents" };

    // Named so a test proves each one; default deny would refuse them anyway.
    public static readonly string[] BlockedPrefixes =
        { "platform", "dev", "impersonation", "panel", "auth", "payments", "webhooks", "integrations", "finance" };

    public static readonly HashSet<string> MoneySegments = new(StringComparer.OrdinalIgnoreCase)
    {
        "payments", "payment", "payment-settings", "finance", "wallet", "wallets", "refunds", "kiosk", "cash", "venue-code",
        "pay-at-venue", "razorpay", "cashfree", "instamojo", "instamojo-archive", "top-ups", "payout-account", "vendor",
        "vendor-onboarding", "invoices", "receipt",
    };

    /// <summary>
    /// The only money routes that pass, and only when Events:PaymentsEnabled is on (plan E8: ROW pays through Stripe,
    /// so nothing gateway-shaped: no Razorpay / Cashfree / Instamojo, route transfers, payouts, settlements, top-ups,
    /// reconciliation, platform/** or finance/**). Signed-in only. "{id}" is a GUID; every other part is literal.
    /// </summary>
    public static readonly string[] MoneyRoutes =
    {
        "GET events/{id}/payments",
        "GET events/{id}/refunds",
        "POST events/{id}/registrations/{id}/receipt",
        "GET events/{id}/registrations/{id}/payments/{id}/invoice.pdf",
        "GET events/{id}/cash/pending",
        "POST events/{id}/registrations/{id}/cash",
        "POST events/{id}/registrations/{id}/venue-code/resend",
        "GET events/{id}/kiosk",
        "GET events/{id}/kiosk/stats",
        "GET events/{id}/kiosk/search",
        "POST events/{id}/kiosk/code-lookup",
        "GET events/{id}/kiosk/form",
        "POST events/{id}/kiosk/evaluate",
        "POST events/{id}/kiosk/walk-ins",
        "POST events/{id}/kiosk/registrations/{id}/check-in",
        "POST events/{id}/kiosk/registrations/{id}/cash",
        "GET events/{id}/kiosk/volunteers",
        "POST events/{id}/kiosk/volunteers",
        "DELETE events/{id}/kiosk/volunteers/{id}",
        "GET events/{id}/finance/summary",
        "GET events/{id}/finance/statement",
        "GET events/{id}/finance/statement/export",
        "GET events/{id}/finance/reports/transactions",
        "GET events/{id}/finance/transactions",
        "POST events/{id}/finance/transactions/manual",
        "GET events/{id}/finance/transactions/manual/expected",
        "GET events/{id}/finance/transactions/manual/registrations",
        "GET events/{id}/finance/transactions/{id}",
        "PATCH events/{id}/finance/transactions/{id}",
        "POST events/{id}/finance/transactions/{id}/void-code",
        "POST events/{id}/finance/transactions/{id}/void",
        "GET events/{id}/wallet/summary",
        "GET events/{id}/wallet/wallets",
        "GET events/{id}/wallet/wallets/{id}",
        "GET events/{id}/wallet/wallets/{id}/transactions",
        "GET events/{id}/wallet/wallets/{id}/link",
        "POST events/{id}/wallet/wallets/{id}/adjust",
        "GET events/{id}/wallet/transactions",
        "GET events/{id}/wallet/export",
        "GET events/{id}/gate/badges/{id}/wallet",
        "GET orgs/{id}/event-groups/{id}/wallet/summary",
        "GET me/wallets",
        "GET me/wallets/{id}/transactions",
        "GET me/wallets/{id}/transactions/{id}",
        "POST gate/vendor/preview",
        "POST gate/vendor/charge",
        "GET gate/vendor/transactions",
        "GET gate/vendor/summary",
        "GET gate/vendor/menu",
        "PUT gate/vendor/menu",
    };

    /// <summary>Public money routes: only with Events:PaymentsEnabled on and a signed-in ROW member (their own invoice;
    /// Events checks the registration belongs to the caller).</summary>
    public static readonly string[] PublicMoneyRoutes =
    {
        "GET public/registrations/{id}/payments/{id}/invoice.pdf",
    };

    /// <summary>The only Events platform routes ROW forwards: payments flag on and a ROW SuperAdmin caller. Every other
    /// platform/** route stays blocked for everyone.</summary>
    public static readonly string[] PlatformRoutes =
    {
        "POST platform/payments/{id}/refunds",
        "POST platform/payments/{id}/review/resolve",
        "GET platform/fee-rules",
        "POST approvals/refund/{id}/approve",
        "POST approvals/refund/{id}/reject",
    };

    /// <summary>Non-money routes for a ROW SuperAdmin whatever the payments flag says: the recycle bin (Events lists deleted
    /// events only here; the admin filters them to the org) and the go-live requests waiting for a decision.</summary>
    public static readonly string[] AdminPlatformRoutes =
    {
        "GET platform/deleted-events",
        "GET approvals",
        "POST approvals/go_live/{id}/approve",
        "POST approvals/go_live/{id}/reject",
    };

    private static (string Method, string[] Parts)[] Shapes(IEnumerable<string> routes) =>
        routes.Select(r => r.Split(' ')).Select(p => (p[0], p[1].Split('/'))).ToArray();

    private static readonly (string Method, string[] Parts)[] MoneyShapes = Shapes(MoneyRoutes);
    private static readonly (string Method, string[] Parts)[] PublicMoneyShapes = Shapes(PublicMoneyRoutes);
    private static readonly (string Method, string[] Parts)[] PlatformShapes = Shapes(PlatformRoutes);
    private static readonly (string Method, string[] Parts)[] AdminPlatformShapes = Shapes(AdminPlatformRoutes);

    private static bool IsMoneyRoute(string[] segs, string method) => Matches(MoneyShapes, segs, method);

    private static bool Matches((string Method, string[] Parts)[] shapes, string[] segs, string method) => shapes.Any(r =>
        r.Method.Equals(method, StringComparison.OrdinalIgnoreCase) && r.Parts.Length == segs.Length
        && r.Parts.Zip(segs).All(p => p.First == "{id}" ? Guid.TryParse(p.Second, out _) : p.First.Equals(p.Second, StringComparison.OrdinalIgnoreCase)));

    private static readonly Result No = new(false, null);

    /// <summary>Routes only a ROW SuperAdmin may reach: the bridge looks the role up for exactly these paths.</summary>
    public static bool IsSuperAdminArea(string path) => path.Split('/')[0].ToLowerInvariant() is "platform" or "approvals";

    /// <summary><paramref name="path"/> is relative to Events' api/v1 (e.g. "events/{id}/form" or "public/events/x").</summary>
    /// <param name="signedIn">a public route called with a valid ROW sign-in</param>
    /// <param name="superAdmin">the signed-in caller is a ROW SuperAdmin (only for <see cref="IsSuperAdminArea"/>)</param>
    public static Result Check(string? path, string method, bool isPublic, bool paymentsEnabled = false, bool signedIn = false,
        bool superAdmin = false)
    {
        var segs = (path ?? "").Split('/');
        // Plain segments only: no empty, dot, encoded or backslash parts that could reach another route upstream.
        if (segs.Any(s => s.Length == 0 || s is "." or ".." || s.IndexOfAny(['%', '\\', ':', '?', '#']) >= 0)) return No;
        if (segs.Any(s => s.Contains("whatsapp", StringComparison.OrdinalIgnoreCase))) return No;
        if (IsSuperAdminArea(path!))
            return superAdmin && !isPublic
                && (Matches(AdminPlatformShapes, segs, method) || paymentsEnabled && Matches(PlatformShapes, segs, method))
                ? new(true, null) : No;
        // Money: blocked unless the flag is on and the path is one exact allowlisted shape; the checks below still run.
        if (segs.Any(MoneySegments.Contains) && !(paymentsEnabled
                && (isPublic ? signedIn && Matches(PublicMoneyShapes, segs, method) : IsMoneyRoute(segs, method)))) return No;
        var first = segs[0].ToLowerInvariant();
        if (isPublic) return first == "public" && segs.Length > 1 ? new(true, null) : No;
        if (BlockedPrefixes.Contains(first) || !Allowed.Contains(first)) return No;

        switch (first)
        {
            case "exhibitor":
                return segs.Length >= 3 && segs[1].Equals("companies", StringComparison.OrdinalIgnoreCase) ? new(true, null) : No;
            case "qr":
                // Stall QR resolve (Events QrController): read only, one token.
                return segs.Length == 2 && HttpMethods.IsGet(method) ? new(true, null) : No;
            case "dashboard":
                // Events' one panel dashboard and its export, scoped to the caller's memberships by Events. Read only.
                return HttpMethods.IsGet(method) && (segs.Length == 1 || (segs.Length == 2 && segs[1].Equals("export", StringComparison.OrdinalIgnoreCase)))
                    ? new(true, null) : No;
            case "company-documents":
                // Signed download of an exhibitor company's verification document: GET {companyId}/{docType} only.
                return segs.Length == 3 && HttpMethods.IsGet(method) && Guid.TryParse(segs[1], out _) ? new(true, null) : No;
            case "orgs":
                // Only orgs/{orgId}[/...]: listing, creating (EventsLinkService does that) and editing an org are blocked.
                if (segs.Length < 2 || !Guid.TryParse(segs[1], out var org)) return No;
                if (segs.Length == 2 && !HttpMethods.IsGet(method)) return No;
                if (segs.Length >= 3 && segs[2].Equals("provision-login", StringComparison.OrdinalIgnoreCase)) return No;
                return new(true, org.ToString());
            default:
                return new(true, null);
        }
    }

    /// <summary>Exports, downloads and uploads get the long timeout.</summary>
    public static bool IsLong(string path, HttpRequest req) => req.HasFormContentType
        || path.Split('/').Any(s => s.Contains("export", StringComparison.OrdinalIgnoreCase)
                                    || s.Contains("download", StringComparison.OrdinalIgnoreCase)
                                    || s.Contains("pdf", StringComparison.OrdinalIgnoreCase));
}

/// <summary>
/// Forwards a ROW request to Events with the caller's own Events token (plan E2, E3) and streams the answer back.
/// Plain HttpClient streaming: one request type, no routing config, and the retry / 401 rules below need a loop around
/// SendAsync that YARP's IHttpForwarder does not give. Logs method, path, status, duration and ROW user id only.
/// </summary>
public class EventsBridge(HttpClient http, IOptions<EventsOptions> options, EventsTokenService tokens,
    EventsLinkService links, ILogger<EventsBridge> log)
{
    private readonly EventsOptions _opt = options.Value;

    private static readonly string[] RequestHeaders =
        // The public pages' tokens, which Events reads only from these headers: /badge (X-Badge-Link), invitation and
        // preview links on /register and /e (X-Invite-Token, X-Preview-Token). X-Cct-Passkey: CCT session start, delete
        // and delete-referrals need it (without it they were always refused).
        { "Accept", "Accept-Language", "If-None-Match", "If-Modified-Since", "Range", "X-Time-Zone",
          "X-Badge-Link", "X-Invite-Token", "X-Preview-Token", "X-Cct-Passkey" };
    private static readonly string[] ResponseHeaders =
        { "Content-Type", "Content-Length", "Content-Disposition", "Content-Encoding", "Content-Range", "Accept-Ranges",
          "Cache-Control", "ETag", "Last-Modified", "Retry-After" };

    /// <summary>Delay before the one GET retry: backoff plus jitter. Settable so tests do not wait.</summary>
    public Func<TimeSpan> RetryDelay { get; set; } = () => TimeSpan.FromMilliseconds(200 + Random.Shared.Next(0, 300));

    /// <param name="rowUserId">the ROW member; on a public route only when the request carries a valid ROW sign-in</param>
    /// <param name="isPublic">public/** route: anonymous unless signed in; no module check (the event page is public)</param>
    public async Task ForwardAsync(HttpContext ctx, string path, int? rowUserId, bool isPublic = false)
    {
        var sw = Stopwatch.StartNew();
        var status = 0;
        try { status = await ForwardCoreAsync(ctx, path, rowUserId, isPublic); }
        finally
        {
            log.LogInformation("Events bridge {Method} {Path} -> {Status} in {Ms} ms, user {UserId}",
                ctx.Request.Method, path, status, sw.ElapsedMilliseconds, rowUserId);
        }
    }

    private async Task<int> ForwardCoreAsync(HttpContext ctx, string path, int? rowUserId, bool isPublic)
    {
        if (!_opt.Usable) return await FailAsync(ctx, 503, "EVENTS_UNAVAILABLE", "Events is switched off.");
        if (!isPublic && rowUserId == null) return await FailAsync(ctx, 403, "EVENTS_ROUTE_BLOCKED", "Sign in to use Events.");
        var method = ctx.Request.Method;
        // SuperAdmin is looked up only for platform/** (the one place it matters), so other routes cost no query.
        var superAdmin = !isPublic && rowUserId is int sa
            && EventsRoutes.IsSuperAdminArea(path) && await links.IsSuperAdminAsync(sa);
        var route = EventsRoutes.Check(path, method, isPublic, _opt.PaymentsEnabled, signedIn: rowUserId != null, superAdmin);
        if (!route.Allowed) return await FailAsync(ctx, 403, "EVENTS_ROUTE_BLOCKED", "This Events feature is not available in ROW.");
        if (!isPublic && !await links.CanUseEventsAsync(rowUserId!.Value))
            return await FailAsync(ctx, 403, "EVENTS_MODULE_OFF", "Events and QR is not switched on for your district or club.");
        if (route.OrgId != null && !await links.CanReachOrgAsync(rowUserId!.Value, route.OrgId))
            return await FailAsync(ctx, 403, "EVENTS_ORG_NOT_LINKED", "This Events organization is not linked to your district or club.");

        var timeout = TimeSpan.FromSeconds(EventsRoutes.IsLong(path, ctx.Request) ? _opt.ExportTimeoutSeconds : _opt.TimeoutSeconds);
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ctx.RequestAborted);
        cts.CancelAfter(timeout);
        var hasBody = ctx.Request.ContentLength > 0 || ctx.Request.Headers.TransferEncoding.Count > 0;
        // UploadContentFilter read the form through the buffered body; send the original bytes from the start.
        if (hasBody && ctx.Request.Body.CanSeek) ctx.Request.Body.Position = 0;
        var isRead = HttpMethods.IsGet(method) || HttpMethods.IsHead(method);
        bool readRetried = false, tokenRetried = false;

        try
        {
            while (true)
            {
                string? token = null;
                if (rowUserId is int uid)
                {
                    if (!isPublic) token = await tokens.GetAsync(uid, cts.Token);
                    else
                    {
                        // Public route: the member's identity is a bonus (invite-only matching, own invoice); an
                        // exchange failure falls back to anonymous instead of failing the page.
                        try { token = await tokens.GetAsync(uid, cts.Token); }
                        catch (Exception ex) when (ex is EventsException or HttpRequestException or KeyNotFoundException
                                                   || (ex is OperationCanceledException && !cts.IsCancellationRequested))
                        {
                            log.LogInformation("Events bridge public {Path}: token exchange failed ({Reason}), forwarding anonymously",
                                path, ex.GetType().Name);
                            rowUserId = null;
                        }
                    }
                }
                using var req = BuildRequest(ctx, path, token, hasBody);
                HttpResponseMessage resp;
                try { resp = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cts.Token); }
                catch (HttpRequestException) when (isRead && !readRetried)
                {
                    readRetried = true;
                    await Task.Delay(RetryDelay(), cts.Token);
                    continue;
                }
                using (resp)
                {
                    var code = (int)resp.StatusCode;
                    if (code is 502 or 503 or 504 && isRead && !readRetried)
                    {
                        readRetried = true;
                        await Task.Delay(RetryDelay(), cts.Token);
                        continue;
                    }
                    if (code == 401 && rowUserId is int u)
                    {
                        tokens.Invalidate(u);
                        // A streamed body cannot be sent twice: a write's caller retries and gets the fresh token.
                        if (!hasBody && !tokenRetried) { tokenRetried = true; continue; }
                        // Never pass Events' 401 on: ROW's admin and app treat any 401 as "signed out of ROW".
                        return await FailAsync(ctx, 502, "EVENTS_AUTH_FAILED", "Events did not accept the sign-in. Please try again.");
                    }
                    ctx.Response.StatusCode = code;
                    foreach (var name in ResponseHeaders)
                        if (resp.Headers.TryGetValues(name, out var v) || resp.Content.Headers.TryGetValues(name, out v))
                            ctx.Response.Headers[name] = v.ToArray();
                    await resp.Content.CopyToAsync(ctx.Response.Body, cts.Token);
                    return code;
                }
            }
        }
        catch (OperationCanceledException) when (ctx.RequestAborted.IsCancellationRequested)
        {
            return 499; // the caller went away
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or EventsException)
        {
            log.LogWarning("Events bridge {Method} {Path} failed: {Reason}", method, path, ex is EventsException e
                ? $"Events {e.Status} {e.Code}" : ex.GetType().Name);
            if (ctx.Response.HasStarted) { ctx.Abort(); return 502; }
            return await FailAsync(ctx, 503, "EVENTS_UNAVAILABLE", "Events is unavailable right now. Try again in a few minutes.");
        }
    }

    private HttpRequestMessage BuildRequest(HttpContext ctx, string path, string? token, bool hasBody)
    {
        var req = new HttpRequestMessage(new HttpMethod(ctx.Request.Method), _opt.Url("api/v1/" + path + ctx.Request.QueryString.Value));
        // Only listed headers pass: never ROW's Authorization or cookies.
        foreach (var name in RequestHeaders)
            if (ctx.Request.Headers.TryGetValue(name, out var v)) req.Headers.TryAddWithoutValidation(name, v.ToArray());
        if (ctx.Connection.RemoteIpAddress is { } ip) req.Headers.TryAddWithoutValidation("X-Forwarded-For", ip.ToString());
        if (token != null) req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
        if (hasBody)
        {
            req.Content = new StreamContent(ctx.Request.Body);
            if (ctx.Request.ContentType is { } type) req.Content.Headers.TryAddWithoutValidation("Content-Type", type);
            if (ctx.Request.ContentLength is long len) req.Content.Headers.ContentLength = len;
        }
        return req;
    }

    private static async Task<int> FailAsync(HttpContext ctx, int status, string code, string message)
    {
        ctx.Response.StatusCode = status;
        await ctx.Response.WriteAsJsonAsync(new { ok = false, error = new { code, message } });
        return status;
    }

    /// <summary>Events' own health route; false when off, slow or down.</summary>
    public async Task<bool> HealthyAsync(CancellationToken ct)
    {
        if (!_opt.Usable) return false;
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(Math.Min(_opt.TimeoutSeconds, 10)));
            using var resp = await http.GetAsync(_opt.Url("api/v1/health"), cts.Token);
            return resp.IsSuccessStatusCode;
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException) { return false; }
    }
}
