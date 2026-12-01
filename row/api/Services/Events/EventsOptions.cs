namespace RotaryApi.Services.Events;

/// <summary>
/// Kaizen Events bridge settings (section "Events" in configuration). No values in the repo: the server sets them in
/// api\web.config (Events__BaseUrl, Events__ClientId, Events__ClientSecret, Events__Enabled), locally in the gitignored
/// appsettings.Local.json. Enabled=false is the kill switch: every bridge route answers 503.
/// </summary>
public sealed class EventsOptions
{
    public bool Enabled { get; set; }
    /// <summary>Off: every Events money route answers 403. On: only EventsRoutes.MoneyRoutes pass (plan E8, phase 6).</summary>
    public bool PaymentsEnabled { get; set; }
    /// <summary>Events API host, e.g. https://api.example.org (the bridge adds /api/v1/...).</summary>
    public string BaseUrl { get; set; } = "";
    public string ClientId { get; set; } = "";
    public string ClientSecret { get; set; } = "";
    public int TimeoutSeconds { get; set; } = 30;
    /// <summary>Exports, downloads and uploads.</summary>
    public int ExportTimeoutSeconds { get; set; } = 120;
    /// <summary>On: ROW SuperAdmins get Events platform super_admin on ROW's own Events instance (nightly role sync);
    /// off (default): ROW grants none and revokes the ones it granted. Events also needs ServiceClients:AllowSuperAdminGrant.</summary>
    public bool GrantSuperAdmin { get; set; }
    /// <summary>HMAC secret Events signs its webhooks with (Events' OutboundWebhooks:Secret). Empty: /api/events-webhooks answers 404.</summary>
    public string WebhookSecret { get; set; } = "";

    public bool Usable => Enabled && !string.IsNullOrWhiteSpace(BaseUrl);

    public Uri Url(string relative) => new(new Uri(BaseUrl.TrimEnd('/') + "/"), relative);
}

/// <summary>Events answered with an error, or could not be reached in a way the caller should show as "unavailable".</summary>
public sealed class EventsException(int status, string? code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string? Code { get; } = code;
}
