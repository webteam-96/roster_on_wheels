using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>Pen test 5 Dec: email_log kept temporary passwords, one-time codes and live reset / magic links, readable
/// by any Super Admin. The inbox gets the real value; the log copy gets "[hidden]".</summary>
public class EmailSecretTests
{
    [Fact]
    public void Wrapped_value_reaches_the_email_but_not_the_log()
    {
        var body = $"<p><strong>Temporary Password:</strong> {EmailSecret.Wrap("GMQPPHKX")}</p>";
        Assert.Contains("GMQPPHKX", body);
        var logged = EmailSecret.Redact(body);
        Assert.DoesNotContain("GMQPPHKX", logged);
        Assert.Contains(EmailSecret.Mask, logged);
    }

    [Fact]
    public void Every_wrapped_value_in_a_body_is_hidden()
    {
        var body = $"{EmailSecret.Wrap("123456")} and {EmailSecret.Wrap("ABCD-EFGH")}";
        var logged = EmailSecret.Redact(body);
        Assert.DoesNotContain("123456", logged);
        Assert.DoesNotContain("ABCD-EFGH", logged);
    }

    [Theory]
    [InlineData("<a href='https://x.org/admin/reset-password?token=abc%2B123%3D%3D'>Reset</a><p>https://x.org/admin/reset-password?token=abc%2B123%3D%3D</p>", "abc%2B123")]
    [InlineData("<a href=\"https://x.org/admin/login?magic=Zx_9-Yq\">Sign in</a>", "Zx_9-Yq")]
    public void Reset_and_magic_link_tokens_are_hidden(string body, string token)
    {
        var logged = EmailSecret.Redact(body);
        Assert.DoesNotContain(token, logged);
        Assert.Contains("=" + EmailSecret.Mask, logged);
        Assert.Contains("https://x.org/admin/", logged); // the rest of the link stays readable
    }

    [Fact]
    public void Ordinary_html_is_unchanged()
    {
        const string body = "<p>Meeting at 5 PM. <a href='https://x.org/admin/login'>Sign in</a></p>";
        Assert.Equal(body, EmailSecret.Redact(body));
    }
}
