using Microsoft.Extensions.Options;

namespace RotaryApi.Services.Events;

public sealed record EventsRoleSyncRun(int Orgs, int Failed, int Set, int Removed);

/// <summary>
/// Nightly Events role re-sync (plan E5, risk "wrong person gets org powers"): for every switched-on events_org_links
/// row, sets the org_admin / accountant memberships ROW's offices call for and removes stale ones
/// (EventsLinkService.SyncRolesAsync). Runs once a day at Events:RoleSyncHour (default 3) in the brand's time zone.
/// An API hosted service, not a row/workers process: the sync is EventsLinkService (API code, Events HTTP clients and
/// options), the same as DailyStatsReportBackgroundService. Does nothing while Events:Enabled is false or the events_qr
/// platform feature is off; a link whose module was removed is switched off (memberships removed, data stays); then
/// ROW SuperAdmins get or lose Events platform super_admin (Events:GrantSuperAdmin). One org failing does not stop the
/// others; logs counts only.
/// </summary>
public class EventsRoleSyncBackgroundService(IServiceScopeFactory scopes, IOptionsMonitor<EventsOptions> options,
    IConfiguration config, ILogger<EventsRoleSyncBackgroundService> log) : BackgroundService
{
    private readonly int _hour = config.GetValue<int?>("Events:RoleSyncHour") is int h and >= 0 and <= 23 ? h : 3;
    private readonly string _cs = config.GetConnectionString("DefaultConnection") ?? "";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var first = true;
        while (!stoppingToken.IsCancellationRequested)
        {
            // First run a minute after start, so a deploy or a new setup has its roles without waiting for the night.
            try { await Task.Delay(first ? TimeSpan.FromMinutes(1) : TimeUntilNextRun(), stoppingToken); }
            catch (OperationCanceledException) { break; }
            first = false;

            if (!options.CurrentValue.Usable) continue; // kill switch: checked each night, so turning Events on needs no restart
            try
            {
                await JobRuns.RunAsync("Events roles", TimeSpan.FromHours(24), async () =>
                {
                    if (!await FeatureGate.IsOnAsync(EventsLinkService.FeatureKey, _cs)) return;
                    using var scope = scopes.CreateScope();
                    await RunOnceAsync(scope.ServiceProvider.GetRequiredService<EventsLinkService>(), log, stoppingToken,
                        options.CurrentValue.GrantSuperAdmin);
                });
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                log.LogError("Events role re-sync could not start: {Reason}", ex.GetType().Name);
            }
        }
    }

    public static async Task<EventsRoleSyncRun> RunOnceAsync(EventsLinkService links, ILogger log, CancellationToken ct,
        bool grantSuperAdmin = false)
    {
        int orgs = 0, failed = 0, set = 0, removed = 0;
        foreach (var (scopeType, scopeId, orgId, moduleOn) in await links.EnabledLinksAsync())
        {
            ct.ThrowIfCancellationRequested();
            orgs++;
            try
            {
                var r = moduleOn
                    ? await links.SyncRolesAsync(scopeType, scopeId, orgId, ct)
                    : null;
                if (!moduleOn) await links.DisableAsync(new EventsLinkRow(scopeType, scopeId, "", orgId, true), ct);
                set += r?.Set ?? 0;
                removed += r?.Removed ?? 0;
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                failed++;
                log.LogWarning("Events role re-sync {ScopeType} {ScopeId} failed: {Reason}", scopeType, scopeId,
                    ex is EventsException e ? $"Events {e.Status} {e.Code}" : ex.GetType().Name);
            }
        }
        log.LogInformation("Events role re-sync: {Orgs} orgs, {Failed} failed, {Set} memberships set, {Removed} removed",
            orgs, failed, set, removed);
        try
        {
            var p = await links.SyncPlatformAdminsAsync(grantSuperAdmin, ct);
            log.LogInformation("Events platform super_admin: {Granted} granted, {Revoked} revoked", p.Set, p.Removed);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            log.LogWarning("Events platform super_admin sync failed: {Reason}",
                ex is EventsException e ? $"Events {e.Status} {e.Code}" : ex.GetType().Name);
        }
        return new EventsRoleSyncRun(orgs, failed, set, removed);
    }

    private TimeSpan TimeUntilNextRun()
    {
        var now = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, Brand.TimeZone);
        var run = new DateTimeOffset(now.Year, now.Month, now.Day, _hour, 0, 0, now.Offset);
        if (run <= now) run = run.AddDays(1);
        return run - now;
    }
}
