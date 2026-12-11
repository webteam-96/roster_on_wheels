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

    /// <summary>
    /// SEC-S-011: only a message this code wrote goes to the client. The same exception types thrown from inside the
    /// runtime, Dapper or the MySQL driver ("Sequence contains no elements", connection state, column mapping) carry
    /// internals, so those take the generic 500 path and are logged.
    /// </summary>
    public static bool IsOurMessage(Exception ex) =>
        ex.TargetSite?.DeclaringType?.Assembly is not { } thrower || thrower == typeof(SafeErrors).Assembly;

    private static readonly System.Text.RegularExpressions.Regex TooLong = new(
        @"^The field (\w+) must be a string (?:or array type )?with a maximum length of '?(\d+)'?\.$",
        System.Text.RegularExpressions.RegexOptions.Compiled);

    /// <summary>The framework's wording for an over-long value, in plain words: "Member name must be at most 200 characters."</summary>
    public static string Plain(string message)
    {
        var m = TooLong.Match(message);
        if (!m.Success) return message;
        var words = System.Text.RegularExpressions.Regex.Replace(m.Groups[1].Value, "(?<=[a-z0-9])(?=[A-Z])", " ");
        return $"{words[..1]}{words[1..].ToLowerInvariant()} must be at most {m.Groups[2].Value} characters.";
    }
}

/// <summary>Content-Security-Policy of API answers.</summary>
public static class ApiHeaders
{
    public const string DefaultCsp = "frame-ancestors 'self'; object-src 'self'; base-uri 'none'";
    public const string JsonCsp = "default-src 'none'; frame-ancestors 'self'; base-uri 'none'";

    /// <summary>JSON answers get the locked policy; pages, files and anything that set its own policy (uploads) keep theirs.</summary>
    public static string? CspFor(string? contentType, string? current) =>
        current == DefaultCsp && contentType != null && contentType.StartsWith("application/json", StringComparison.OrdinalIgnoreCase)
            ? JsonCsp : current;
}
