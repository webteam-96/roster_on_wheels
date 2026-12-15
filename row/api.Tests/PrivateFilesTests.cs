using Microsoft.Extensions.Configuration;
using RotaryApi.Services;

namespace RotaryApi.Tests;

public class PrivateFilesTests
{
    private static void Setup() => PrivateFiles.Configure(
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["JwtSettings:Secret"] = "test-secret" }).Build(),
        Path.GetTempPath(), null);

    private static (string P, long E, string S) Parts(string url)
    {
        var q = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(new Uri("http://x" + url).Query);
        return (q["p"]!, long.Parse(q["e"]!), q["s"]!);
    }

    [Fact]
    public void Sign_LeavesPublicValuesAlone_AndSignsPrivateOnes()
    {
        Setup();
        Assert.Null(PrivateFiles.Sign(null));
        Assert.Equal("/Documents/directory/a.jpg", PrivateFiles.Sign("/Documents/directory/a.jpg"));
        Assert.StartsWith("/api/private-files?p=", PrivateFiles.Sign("/private/credit-proofs/a.pdf"));
        Assert.StartsWith("/api/private-files?p=", PrivateFiles.Sign("/Documents/CreditProofs/a.pdf"));
        Assert.Equal("/Documents/ClubDues/x.pdf", PrivateFiles.Rooted("x.pdf", "ClubDues"));
    }

    [Fact]
    public void Verify_RejectsTamperedPathOrSignature_AndExpiredLinks()
    {
        Setup();
        var now = DateTimeOffset.UtcNow;
        var (p, e, s) = Parts(PrivateFiles.Sign("/private/credit-proofs/a.pdf", now)!);
        Assert.True(PrivateFiles.Verify(p, e, s, now));
        Assert.False(PrivateFiles.Verify("/private/credit-proofs/b.pdf", e, s, now));
        Assert.False(PrivateFiles.Verify(p, e + 1, s, now));
        Assert.False(PrivateFiles.Verify(p, e, s + "x", now));
        Assert.False(PrivateFiles.Verify(p, e, s, now.Add(PrivateFiles.Lifetime).AddMinutes(1)));
        Assert.False(PrivateFiles.Verify("/Documents/directory/a.jpg", e, s, now));
    }

    [Fact]
    public void Resolve_NeverLeavesTheRoots()
    {
        Setup();
        Assert.Null(PrivateFiles.Resolve("/private/../../Windows/win.ini"));
        Assert.Null(PrivateFiles.Resolve("/Documents/CreditProofs/../../appsettings.json"));
        Assert.Null(PrivateFiles.Resolve("/Documents/directory/a.jpg"));
    }

    [Theory]
    [InlineData("/Documents/OCV/Group5/a.pdf", true)]
    [InlineData("/documents/ocv/Group5/a.pdf", true)]
    [InlineData("/Documents//OCV/Group5/a.pdf", true)]
    [InlineData("/Documents/OCV./Group5/a.pdf", true)]
    [InlineData("/Documents/OCV\\Group5\\a.pdf", true)]
    [InlineData("/Documents/x/../CreditProofs/a.pdf", true)]
    [InlineData("/Documents/OCVphotos/a.jpg", false)]
    [InlineData("/Documents/directory/a.jpg", false)]
    [InlineData("/api/clubs", false)]
    public void Private_folders_are_never_served_directly(string path, bool blocked)
    {
        Setup();
        Assert.Equal(blocked, PrivateFiles.BlocksStatic(new Microsoft.AspNetCore.Http.PathString(path)));
    }

    [Fact]
    public void A_visit_document_gets_a_signed_link_and_a_report_gets_the_sign_in_page()
    {
        Setup();
        Assert.StartsWith("/api/private-files?p=", PrivateFiles.Sign("/Documents/OCV/Group5/a.pdf"));
        Assert.StartsWith("/api/private-files?p=", PrivateFiles.Sign("/private/ocv/Group5/a.pdf"));
        Assert.Equal("https://x.test/admin/clubs/5/ocv-gov/v2/report?yearId=47", PrivateFiles.OcvReportPage("https://x.test/admin/", 5, 47));
        Assert.Null(PrivateFiles.OcvReportPage(" ", 5, 47));
    }
}
