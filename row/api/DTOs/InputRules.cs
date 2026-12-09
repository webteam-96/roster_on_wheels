using System.ComponentModel.DataAnnotations;

namespace RotaryApi.DTOs;

// Server-side validation (7 Dec, after the 5 Dec pen test): small attributes the DTOs share. All of them accept
// null / blank, so an optional field stays optional; pair with [Required] where the form requires the field.

/// <summary>Blank, or one email address (the built-in [EmailAddress] refuses "", which optional fields send).
/// The domain needs a dot ("x@example" is refused); the admin uses the same pattern (admin/src/lib/textInput.ts EMAIL_REGEX).</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class OptionalEmailAttribute : ValidationAttribute
{
    private static readonly System.Text.RegularExpressions.Regex Email = new(@"^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$");

    public override bool IsValid(object? value) =>
        value is not string s || string.IsNullOrWhiteSpace(s) || Email.IsMatch(s.Trim());

    public override string FormatErrorMessage(string name) => $"{name} must be a valid email address.";
}

/// <summary>Blank, a link without a scheme ("www.x.org", saved data has these), or an http(s) / mailto / tel link.
/// Refuses javascript:, data: and other schemes that would run or load something when the link is clicked.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class SafeLinkAttribute : ValidationAttribute
{
    private static readonly string[] Schemes = { "http", "https", "mailto", "tel" };

    public override bool IsValid(object? value)
    {
        if (value is not string s || string.IsNullOrWhiteSpace(s)) return true;
        // Browsers drop tabs, newlines and spaces inside a scheme ("java\tscript:"), so drop them before reading it.
        var t = new string(s.Where(c => !char.IsWhiteSpace(c) && !char.IsControl(c)).ToArray());
        var colon = t.IndexOf(':');
        var scheme = colon > 0 ? t[..colon] : "";
        // "www.x.org:8080/a" or "/page" carry no scheme; a scheme is letters only before the first ':'.
        return scheme.Length == 0 || !scheme.All(char.IsAsciiLetter) || Schemes.Contains(scheme, StringComparer.OrdinalIgnoreCase);
    }

    public override string FormatErrorMessage(string name) => $"{name} must be a web link (http or https).";
}

/// <summary>Blank, or one of the listed values (case ignored).</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class OneOfAttribute(params string[] allowed) : ValidationAttribute
{
    public override bool IsValid(object? value) =>
        value is not string s || string.IsNullOrWhiteSpace(s) || allowed.Contains(s.Trim(), StringComparer.OrdinalIgnoreCase);

    public override string FormatErrorMessage(string name) => $"{name} must be one of: {string.Join(", ", allowed)}.";
}
