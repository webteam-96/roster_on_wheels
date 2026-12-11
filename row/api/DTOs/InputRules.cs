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

/// <summary>Blank, or email addresses separated by comma or semicolon (CC and approver lines of the dues and
/// payment link forms).</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class EmailListAttribute : ValidationAttribute
{
    public override bool IsValid(object? value) => RotaryApi.Services.ValueRules.EmailList(value as string, "") == null;

    public override string FormatErrorMessage(string name) => RotaryApi.Services.ValueRules.EmailList("x", name)!;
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

    /// <summary>For public reads: a link saved before the rule existed (javascript: and the like) goes out as no link.</summary>
    public static string? OrNull(string? link) => new SafeLinkAttribute().IsValid(link) ? link : null;
}

/// <summary>Blank, or one of the listed values (case ignored).</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class OneOfAttribute(params string[] allowed) : ValidationAttribute
{
    public override bool IsValid(object? value) =>
        value is not string s || string.IsNullOrWhiteSpace(s) || allowed.Contains(s.Trim(), StringComparer.OrdinalIgnoreCase);

    public override string FormatErrorMessage(string name) => $"{name} must be one of: {string.Join(", ", allowed)}.";
}

/// <summary>A money amount: never negative, never above the platform limit (RotaryApi.Services.ValueRules.MaxMoney).
/// Null passes; <c>ZeroAllowed = false</c> for an amount that must be paid.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class MoneyAttribute : ValidationAttribute
{
    public bool ZeroAllowed { get; set; } = true;

    protected override ValidationResult? IsValid(object? value, ValidationContext context) =>
        value is null ? ValidationResult.Success
        : RotaryApi.Services.ValueRules.Money(Convert.ToDecimal(value), context.DisplayName, ZeroAllowed) is { } error
            ? new ValidationResult(error, new[] { context.MemberName ?? "" }) : ValidationResult.Success;
}

/// <summary>A whole number that counts something (credits, points, sort order): min to max, default 0 to 10,000,000.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class CountAttribute : ValidationAttribute
{
    public long Min { get; set; }
    public long Max { get; set; } = RotaryApi.Services.ValueRules.MaxCount;

    protected override ValidationResult? IsValid(object? value, ValidationContext context) =>
        value is null ? ValidationResult.Success
        : RotaryApi.Services.ValueRules.Count(Convert.ToInt64(value), context.DisplayName, Min, Max) is { } error
            ? new ValidationResult(error, new[] { context.MemberName ?? "" }) : ValidationResult.Success;
}

/// <summary>Blank, or a phone number: digits with optional +, spaces, dashes and brackets, 6 to 15 digits.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class PhoneTextAttribute : ValidationAttribute
{
    public override bool IsValid(object? value) => value is not string s || RotaryApi.Services.ValueRules.Phone(s) == null;

    public override string FormatErrorMessage(string name) => $"{name} is not a valid phone number.";
}
