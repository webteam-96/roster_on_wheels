using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace RotaryApi.Controllers;

/// <summary>
/// Serves the documentation and QA data behind the admin /document page (SuperAdmin only). The files are written by
/// qa/tools/build_doc_data.py into App_Data/qa-docs, outside wwwroot, because they include the security report.
/// </summary>
[ApiController]
[Route("api/qa-docs")]
[Authorize]
public class QaDocsController : ControllerBase
{
    private readonly string _root;

    public QaDocsController(IWebHostEnvironment env)
    {
        _root = Path.Combine(env.ContentRootPath, "App_Data", "qa-docs");
    }

    [HttpGet("{name}")]
    public IActionResult GetDoc(string name)
    {
        Response.Headers.CacheControl = "private, no-store";
        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can view the documentation." });

        var file = QaDocPaths.JsonFile(_root, name);
        if (file == null || !System.IO.File.Exists(file)) return NotFound();
        return PhysicalFile(file, "application/json");
    }

    [HttpGet("evidence/{**path}")]
    public IActionResult GetEvidence(string? path)
    {
        Response.Headers.CacheControl = "private, no-store";
        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can view the documentation." });

        var file = QaDocPaths.EvidenceFile(_root, path);
        if (file == null || !System.IO.File.Exists(file)) return NotFound();
        return PhysicalFile(file, QaDocPaths.ContentTypes[Path.GetExtension(file).ToLowerInvariant()]);
    }

    private bool IsSuperAdmin()
    {
        return User.FindFirst("roles")?.Value?.Contains("SuperAdmin") == true;
    }
}

/// <summary>Turns a request value into a file path inside App_Data/qa-docs, or null when it is not allowed.</summary>
internal static class QaDocPaths
{
    internal static readonly Dictionary<string, string> ContentTypes = new()
    {
        [".png"] = "image/png", [".jpg"] = "image/jpeg", [".json"] = "application/json",
    };

    // "_" is allowed because the per-role result files carry the role key (results-club_admin.json).
    // \z, not $: $ also matches before a trailing newline.
    private static readonly Regex Name = new("^[a-z0-9_-]+\\z", RegexOptions.CultureInvariant);

    internal static string? JsonFile(string root, string? name) =>
        name != null && name.Length <= 80 && Name.IsMatch(name) ? Path.Combine(root, name + ".json") : null;

    internal static string? EvidenceFile(string root, string? path)
    {
        if (string.IsNullOrWhiteSpace(path) || !ContentTypes.ContainsKey(Path.GetExtension(path).ToLowerInvariant())) return null;
        try
        {
            var folder = Path.GetFullPath(Path.Combine(root, "evidence")) + Path.DirectorySeparatorChar;
            var full = Path.GetFullPath(Path.Combine(folder, path));
            return full.StartsWith(folder, StringComparison.Ordinal) ? full : null;
        }
        catch (Exception e) when (e is ArgumentException or NotSupportedException or PathTooLongException)
        {
            return null; // characters a path cannot hold
        }
    }
}
