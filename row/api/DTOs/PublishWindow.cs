using System.ComponentModel.DataAnnotations;

namespace RotaryApi.DTOs;

/// <summary>Live test 5 Dec: announcements, documents, newsletters and upcoming events saved with no title and no
/// dates when the body skipped the admin form. The server checks what the forms check: both dates given, expiry not
/// before publish. ("Not in the past" stays a form rule: editing an older record must still save.)</summary>
internal static class PublishWindow
{
    public static IEnumerable<ValidationResult> Check(DateTime publish, DateTime expiry,
        string publishField = "PublishDateTime", string expiryField = "ExpiryDateTime")
    {
        if (publish == default)
            yield return new ValidationResult("Publish date and time are required.", new[] { publishField });
        if (expiry == default)
            yield return new ValidationResult("Expiry date and time are required.", new[] { expiryField });
        else if (publish != default && expiry < publish)
            yield return new ValidationResult("Expiry date and time must be on or after the publish date and time.", new[] { expiryField });
    }
}
