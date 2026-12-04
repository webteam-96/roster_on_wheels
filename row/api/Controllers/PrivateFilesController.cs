using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.StaticFiles;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>
/// Serves private uploads (credit proofs, offline payment attachments) by a signed, expiring URL that only an
/// authorized response hands out (see <see cref="PrivateFiles"/>). No bearer token: the signature is the permission.
/// </summary>
[ApiController]
[Route("api/private-files")]
[AllowAnonymous]
public class PrivateFilesController : ControllerBase
{
    private static readonly FileExtensionContentTypeProvider Types = new();
    private static readonly HashSet<string> Inline = new(StringComparer.OrdinalIgnoreCase)
        { "application/pdf", "image/jpeg", "image/png", "image/gif", "image/webp" };

    [HttpGet]
    public IActionResult Get([FromQuery] string p, [FromQuery] long e, [FromQuery] string? s)
    {
        if (string.IsNullOrEmpty(p) || !PrivateFiles.Verify(p, e, s, DateTimeOffset.UtcNow))
            return NotFound(new { message = "This link has expired. Open the page again to get a new one." });
        var file = PrivateFiles.Resolve(p);
        if (file == null) return NotFound(new { message = "File not found." });

        var type = Types.TryGetContentType(file, out var t) ? t : "application/octet-stream";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers["Cache-Control"] = "private, no-store";
        // Images and PDFs open in the tab; anything else downloads, so an uploaded HTML/SVG never runs on our origin.
        return Inline.Contains(type)
            ? PhysicalFile(file, type)
            : PhysicalFile(file, "application/octet-stream", Path.GetFileName(file));
    }
}
