using System.Security.Cryptography;
using System.Text;

namespace RotaryApi.Services;

/// <summary>
/// Uploads that must not be public (credit purchase proofs, offline payment attachments, governor-visit documents). New files are saved under
/// ContentRoot/App_Data/private-uploads (outside wwwroot) and stored as "/private/{folder}/{name}". Clients get a
/// short-lived signed URL (/api/private-files?p=..&amp;e=..&amp;s=..) only inside a response that is already
/// authorized (the owning admin, or the holder of the approval / pay link), so the existing &lt;a href&gt; links keep
/// working without a bearer token. Older files stored under /Documents/... are served through the same URL.
/// </summary>
public static class PrivateFiles
{
    public const string Prefix = "/private/";
    public static readonly TimeSpan Lifetime = TimeSpan.FromHours(2);

    // Legacy /Documents folders that held private uploads (offline attachments shared folders with public logos).
    private static readonly string[] LegacyFolders = { "CreditProofs", "ClubDues", "Membershipduesdocument", "OlineEvnetPaymentlink", "OCV" };

    // Folders where every file is private, so a direct /Documents request is refused (the others also hold public logos).
    private static readonly string[] BlockedFolders = { "CreditProofs", "OCV" };

    private static byte[] _key = Array.Empty<byte>();
    private static string _privateRoot = "";
    private static string _webRoot = "";

    public static void Configure(IConfiguration config, string contentRoot, string? webRoot)
    {
        var secret = config["JwtSettings:Secret"] ?? "";
        _key = SHA256.HashData(Encoding.UTF8.GetBytes("row-private-files:" + secret));
        _privateRoot = Path.Combine(contentRoot, "App_Data", "private-uploads");
        _webRoot = webRoot ?? Path.Combine(contentRoot, "wwwroot");
    }

    public static async Task<string> SaveAsync(IFormFile file, string folder, string? fileName = null)
    {
        var dir = Path.Combine(_privateRoot, folder);
        Directory.CreateDirectory(dir);
        var name = fileName ?? $"{Guid.NewGuid():N}{Path.GetExtension(file.FileName)}";
        await using (var stream = new FileStream(Path.Combine(dir, name), FileMode.Create))
            await file.CopyToAsync(stream);
        return $"{Prefix}{folder}/{name}";
    }

    /// <summary>True for a stored value this class serves: a /private/ path or a legacy private /Documents path.</summary>
    public static bool IsPrivate(string? path) =>
        !string.IsNullOrEmpty(path) && (path.StartsWith(Prefix, StringComparison.Ordinal) || LegacyFolder(path) != null);

    private static string? LegacyFolder(string path)
    {
        if (!path.StartsWith("/Documents/", StringComparison.Ordinal)) return null;
        var folder = path["/Documents/".Length..].Split('/')[0];
        return LegacyFolders.FirstOrDefault(f => folder.StartsWith(f, StringComparison.Ordinal));
    }

    /// <summary>A stored value as a rooted path: older rows hold a bare file name under /Documents/{legacyFolder}.</summary>
    public static string? Rooted(string? v, string legacyFolder) =>
        string.IsNullOrEmpty(v) || v.StartsWith('/') || v.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? v : $"/Documents/{legacyFolder}/{v}";

    /// <summary>The signed URL for a stored private path; anything else (null, public paths, URLs) is returned as is.</summary>
    public static string? Sign(string? path) => Sign(path, DateTimeOffset.UtcNow);

    public static string? Sign(string? path, DateTimeOffset now)
    {
        if (!IsPrivate(path)) return path;
        var exp = now.Add(Lifetime).ToUnixTimeSeconds();
        return $"/api/private-files?p={Uri.EscapeDataString(path!)}&e={exp}&s={Signature(path!, exp)}";
    }

    public static bool Verify(string path, long exp, string? sig, DateTimeOffset now) =>
        IsPrivate(path) && exp >= now.ToUnixTimeSeconds() && !string.IsNullOrEmpty(sig)
        && CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(sig), Encoding.ASCII.GetBytes(Signature(path, exp)));

    private static string Signature(string path, long exp) =>
        Convert.ToBase64String(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes($"{path}|{exp}")))
            .TrimEnd('=').Replace('+', '-').Replace('/', '_');

    /// <summary>The file on disk for a stored path, or null when it is outside the allowed roots or missing.
    /// A legacy /Documents path is looked up first under private-uploads/legacy (where old files are moved), then wwwroot.</summary>
    public static string? Resolve(string path)
    {
        if (path.StartsWith(Prefix, StringComparison.Ordinal))
            return Inside(_privateRoot, path[Prefix.Length..]);
        if (LegacyFolder(path) == null) return null;
        var rel = path["/Documents/".Length..];
        return Inside(Path.Combine(_privateRoot, "legacy"), rel) ?? Inside(Path.Combine(_webRoot, "Documents"), rel);
    }

    private static string? Inside(string root, string rel)
    {
        var full = Path.GetFullPath(Path.Combine(root, rel.Replace('/', Path.DirectorySeparatorChar)));
        var rootFull = Path.GetFullPath(root) + Path.DirectorySeparatorChar;
        return full.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase) && File.Exists(full) ? full : null;
    }

    /// <summary>Direct static requests to a fully private folder are refused; those files go through the signed URL.
    /// The path is compared as the disk sees it, so "//", "\\" or "OCV." cannot reach the folder another way.</summary>
    public static bool BlocksStatic(PathString path)
    {
        if (!path.HasValue || path.Value!.Contains('\0')) return false;
        var full = Path.GetFullPath(Path.Combine(_webRoot, path.Value.TrimStart('/', '\\').Replace('/', Path.DirectorySeparatorChar)));
        return BlockedFolders.Any(f => full.StartsWith(
            Path.GetFullPath(Path.Combine(_webRoot, "Documents", f)) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>What a saved report (Word, Excel) links to for a governor-visit document: the club's report page, which
    /// asks for a sign-in. A signed file URL would stop working two hours after the export.</summary>
    public static string? OcvReportPage(string? frontendUrl, int clubId, int yearId) =>
        string.IsNullOrWhiteSpace(frontendUrl) ? null : $"{frontendUrl.TrimEnd('/')}/clubs/{clubId}/ocv-gov/v2/report?yearId={yearId}";
}
