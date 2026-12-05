using System.ComponentModel.DataAnnotations;
using RotaryApi.DTOs;

namespace RotaryApi.Tests;

/// <summary>Pen test 5 Dec: a sign-in email longer than sp_auth_get_member_by_email's VARCHAR(200) was a 500.
/// Every request that reaches that procedure caps the email at 200, so [ApiController] answers 400 first.</summary>
public class AuthEmailLengthTests
{
    private static readonly string TooLong = new string('a', 191) + "@x.invalid"; // 201 chars
    private static readonly string Fits = new string('a', 190) + "@x.invalid";    // 200 chars

    public static TheoryData<Func<string, object>> Requests => new()
    {
        e => new LoginRequestDto { Email = e, Password = "x" },
        e => new ForgotPasswordRequestDto { Email = e },
        e => new MobilePasswordLoginDto { Email = e, Password = "x" },
        e => new MobileForgotPasswordDto { Email = e },
        e => new MagicLinkRequest { Email = e },
        e => new MobileMagicCodeRequest { Email = e, Code = "x" },
    };

    private static bool Valid(object dto) =>
        Validator.TryValidateObject(dto, new ValidationContext(dto), new List<ValidationResult>(), validateAllProperties: true);

    [Theory]
    [MemberData(nameof(Requests))]
    public void Email_over_200_characters_is_refused(Func<string, object> make) => Assert.False(Valid(make(TooLong)));

    [Theory]
    [MemberData(nameof(Requests))]
    public void Email_of_200_characters_is_accepted(Func<string, object> make) => Assert.True(Valid(make(Fits)));
}
