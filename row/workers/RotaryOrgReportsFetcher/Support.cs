using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;

namespace RotaryOrgReportsFetcher;

/// One Rotary.org login whose reports are downloaded (appsettings.json Logins).
/// The password is NEVER in this file: it is the login saved (encrypted) by "Sync from Rotary.org" in
/// rotary_org_sync_logins, found by district number + club id (0 = the district / DG login).
public sealed class LoginTarget
{
    public string Name { get; set; } = "";            // file name part, e.g. "DG_D5656" / "Club_D5656"
    public string DistrictNumber { get; set; } = "";
    public int ClubId { get; set; }                    // pk_club_id; 0 = the district's own (DG) login
    public bool Enabled { get; set; } = true;
    public string Country { get; set; } = "";          // typed into a report's "Country" prompt (upstream hard-coded its own country)
}

public sealed class Settings
{
    public string ConnectionString = "";
    public string CredentialKey = "";
    public string LoginUrl = "", RccReportsUrl = "", MfReportsUrl = "", BrowserChannel = "";
    public bool Headless = true;
    public string OutputFolder = "";
    public int KeepDays = 7;
    public int Retries = 3;
    public int ReportTimeoutSeconds = 240;
    public int PauseBetweenReportsSeconds = 5;
    public bool IncludeMembershipFoundation = true;
    public bool KeepRawFiles = true;
    public List<string> SkipReports = new();
    public List<string> SkipClubReportsForDg = new();   // exact names; club-level reports that do not open with the DG login
    public List<LoginTarget> Logins = new();

    public static Settings Load(IConfiguration c) => new()
    {
        ConnectionString = c.GetConnectionString("DefaultConnection") ?? "",
        CredentialKey = c["RotaryOrgSync:CredentialKey"] ?? "",
        LoginUrl = c["RotaryOrg:LoginUrl"] ?? "https://my.rotary.org/user/login?destination=https://rcc.rotary.org/",
        RccReportsUrl = c["RotaryOrg:RccReportsUrl"] ?? "https://rcc.rotary.org/#/reports",
        MfReportsUrl = c["RotaryOrg:MembershipFoundationReportsUrl"] ?? "https://my.rotary.org/en/membership-and-foundation-reports",
        BrowserChannel = c["RotaryOrg:BrowserChannel"] ?? "msedge",
        Headless = !bool.TryParse(c["RotaryOrg:Headless"], out var h) || h,
        OutputFolder = c["Output:Folder"] ?? Path.Combine(AppContext.BaseDirectory, "output"),
        KeepDays = int.TryParse(c["Output:KeepDays"], out var k) && k > 0 ? k : 7,
        KeepRawFiles = !bool.TryParse(c["Output:KeepRawFiles"], out var raw) || raw,
        Retries = int.TryParse(c["Reports:Retries"], out var r) && r > 0 ? r : 3,
        ReportTimeoutSeconds = int.TryParse(c["Reports:TimeoutSeconds"], out var t) && t >= 30 ? t : 240,
        PauseBetweenReportsSeconds = int.TryParse(c["Reports:PauseSeconds"], out var p) && p >= 0 ? p : 5,
        IncludeMembershipFoundation = !bool.TryParse(c["Reports:IncludeMembershipFoundation"], out var mf) || mf,
        Logins = c.GetSection("Logins").Get<List<LoginTarget>>() ?? new(),
        SkipReports = c.GetSection("Reports:SkipReports").Get<List<string>>() ?? new(),
        SkipClubReportsForDg = c.GetSection("Reports:SkipClubReportsForDg").Get<List<string>>() ?? new(),
    };
}

public static class Log
{
    private static readonly object Gate = new();
    public static string? FilePath;
    public static void Info(string m) => Write("INFO ", m);
    public static void Warn(string m) => Write("WARN ", m);
    public static void Error(string m) => Write("ERROR", m);
    private static void Write(string level, string m)
    {
        var line = $"{DateTime.UtcNow:yyyy-MM-dd HH:mm:ss} {level} {m}";
        lock (Gate)
        {
            Console.WriteLine(line);
            if (FilePath != null) try { File.AppendAllText(FilePath, line + Environment.NewLine); } catch { }
        }
    }
}

/// Same format as the web API / RccGoalsFetcher: AES-256-GCM, "v1:" + Base64(nonce[12] + tag[16] + ciphertext).
public static class CredentialCrypto
{
    private const string Prefix = "v1:";
    private const int NonceSize = 12, TagSize = 16;

    public static string Decrypt(string stored, string base64Key)
    {
        if (string.IsNullOrEmpty(stored) || !stored.StartsWith(Prefix, StringComparison.Ordinal))
            throw new CryptographicException("Unknown password format.");
        var blob = Convert.FromBase64String(stored[Prefix.Length..]);
        if (blob.Length < NonceSize + TagSize) throw new CryptographicException("Password value too short.");
        if (string.IsNullOrWhiteSpace(base64Key)) throw new CryptographicException("RotaryOrgSync:CredentialKey is not set.");
        var key = Convert.FromBase64String(base64Key.Trim());
        if (key.Length != 32) throw new CryptographicException("RotaryOrgSync:CredentialKey must be base64 of 32 bytes.");
        var pt = new byte[blob.Length - NonceSize - TagSize];
        using (var aes = new AesGcm(key, TagSize))
            aes.Decrypt(blob.AsSpan(0, NonceSize), blob.AsSpan(NonceSize + TagSize), blob.AsSpan(NonceSize, TagSize), pt);
        return Encoding.UTF8.GetString(pt);
    }
}
