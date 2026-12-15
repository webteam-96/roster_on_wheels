using System.Security.Claims;
using RotaryApi.Services;

namespace RotaryApi.Tests;

public class SignedOutSessionsTests
{
    private static ClaimsPrincipal User(params Claim[] claims) => new(new ClaimsIdentity(claims, "jwt"));

    [Fact]
    public void Renewed_copies_of_one_sign_in_share_a_key_and_two_sign_ins_do_not()
    {
        var phone = SignedOutSessions.NewSession();
        Assert.Equal(SignedOutSessions.KeyOf(User(phone), "h.p.first"), SignedOutSessions.KeyOf(User(phone), "h.p.renewed"));
        Assert.NotEqual(SignedOutSessions.KeyOf(User(phone), "h.p.s"), SignedOutSessions.KeyOf(User(SignedOutSessions.NewSession()), "h.p.s"));
    }

    [Fact]
    public void A_token_without_a_session_number_is_known_by_its_signature()
    {
        Assert.NotEqual(SignedOutSessions.KeyOf(User(), "h.p.one"), SignedOutSessions.KeyOf(User(), "h.p.two"));
        Assert.Null(SignedOutSessions.KeyOf(User(), null));
        Assert.Equal(64, SignedOutSessions.KeyOf(User(), "h.p.one")!.Length);
    }
}
