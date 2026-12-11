using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace RotaryApi.Services;

/// <summary>
/// Security #21, for every upload endpoint at once (global MVC filter, runs before PhotoUploadOptimizeFilter):
/// only the file types some screen accepts may be uploaded (allow list, SEC-FILE-001 / SEC-S-003: the earlier deny
/// list let .xht / .xml / .svgz through, which a browser runs as a page), and a file whose first bytes do not match
/// its extension is refused for the types ROW stores (images, PDF, Word / Excel / PowerPoint). An endpoint's own,
/// narrower list still applies after this.
/// </summary>
public sealed class UploadContentFilter : IAsyncActionFilter
{
    // Everything any upload screen or import takes: photos, PDF, office documents, plain data files.
    // .svg stays (module icons); static files answer it with a sandbox policy.
    private static readonly HashSet<string> Allowed = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".heic", ".heif", ".svg",
        ".pdf", ".doc", ".docx", ".docm", ".dot", ".dotx", ".xls", ".xlsx", ".xlsm", ".ppt", ".pptx", ".pps", ".ppsx",
        ".odt", ".ods", ".odp", ".rtf", ".txt", ".csv", ".ics",
    };

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var req = context.HttpContext.Request;
        if (req.HasFormContentType)
        {
            var form = await req.ReadFormAsync();
            foreach (var file in form.Files)
            {
                var error = Check(file);
                if (error != null)
                {
                    context.Result = new BadRequestObjectResult(new { message = error });
                    return;
                }
            }
        }
        await next();
    }

    /// <summary>Static media a browser may show in the tab: pictures and PDF. Everything else is sent as a download.</summary>
    public static bool OpensInTab(string fileName) =>
        Path.GetExtension(fileName).ToLowerInvariant() is ".jpg" or ".jpeg" or ".png" or ".gif" or ".webp" or ".bmp" or ".pdf" or ".svg"
            or ".ico" or ".css" or ".js" or ".json" or ".woff" or ".woff2" or ".ttf" or ".mp4" or ".txt";

    /// <summary>Null when the file may continue, else the message for the user.</summary>
    public static string? Check(IFormFile file)
    {
        var ext = Path.GetExtension(file.FileName ?? "");
        if (!Allowed.Contains(ext))
            return ext.Length == 0 ? "The file has no type (extension), so it cannot be uploaded." : $"Files of type {ext} cannot be uploaded.";
        if (file.Length > 0 && !FileSignature.Matches(file, ext))
            return $"The file's content does not match its type ({ext}). Upload the original file.";
        return null;
    }
}

/// <summary>Magic-number check: does the start of the file match what its extension claims?</summary>
public static class FileSignature
{
    private static readonly byte[] Ole = { 0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1 }; // .doc .xls .ppt
    private static readonly byte[] Zip = { 0x50, 0x4B, 0x03, 0x04 };                           // .docx .xlsx .pptx

    /// <summary>True for a matching start, or for an extension this check does not know.</summary>
    public static bool Matches(IFormFile file, string extension)
    {
        var head = new byte[12];
        int n;
        try
        {
            using var s = file.OpenReadStream();
            n = s.Read(head, 0, head.Length);
        }
        catch (IOException) { return false; }
        bool Starts(byte[] sig) => n >= sig.Length && head.AsSpan(0, sig.Length).SequenceEqual(sig);
        return extension.ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => Starts(new byte[] { 0xFF, 0xD8, 0xFF }),
            ".png" => Starts(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }),
            ".gif" => Starts("GIF8"u8.ToArray()),
            ".webp" => n >= 12 && Starts("RIFF"u8.ToArray()) && head.AsSpan(8, 4).SequenceEqual("WEBP"u8),
            ".bmp" => Starts("BM"u8.ToArray()),
            ".pdf" => Starts("%PDF-"u8.ToArray()),
            ".docx" or ".xlsx" or ".pptx" => Starts(Zip),
            ".doc" or ".xls" or ".ppt" => Starts(Ole),
            _ => true,
        };
    }
}
