using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace RotaryApi.Services;

/// <summary>Which model-binding errors carry internal detail (parser exceptions, .NET type names, byte offsets).</summary>
public static class SafeErrors
{
    public static bool IsInternal(ModelError e) =>
        e.Exception != null
        || e.ErrorMessage.Contains("System.", StringComparison.Ordinal)
        || e.ErrorMessage.Contains("LineNumber", StringComparison.Ordinal)
        || e.ErrorMessage.Contains("BytePosition", StringComparison.Ordinal);
}
