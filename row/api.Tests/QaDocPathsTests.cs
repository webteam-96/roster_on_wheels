using RotaryApi.Controllers;

namespace RotaryApi.Tests;

public class QaDocPathsTests
{
    private static readonly string Root = Path.Combine(Path.GetTempPath(), "qa-docs");

    [Theory]
    [InlineData("overview")]
    [InlineData("results-summary")]
    [InlineData("results-club_admin")]
    public void JsonFile_AllowsPlainNames(string name) =>
        Assert.Equal(Path.Combine(Root, name + ".json"), QaDocPaths.JsonFile(Root, name));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("..")]
    [InlineData("../appsettings")]
    [InlineData("..\\appsettings")]
    [InlineData("results.club")]
    [InlineData("results%2e%2e")]
    [InlineData("Overview")]
    [InlineData("overview.json")]
    [InlineData("evidence/a")]
    [InlineData("a b")]
    [InlineData("a\n")]
    public void JsonFile_RefusesEverythingElse(string? name) => Assert.Null(QaDocPaths.JsonFile(Root, name));

    [Theory]
    [InlineData("authz/SEC-S-001.json")]
    [InlineData("districts/SA-DIST-001.png")]
    [InlineData("a/b/c.JPG")]
    public void EvidenceFile_AllowsFilesInsideTheEvidenceFolder(string path)
    {
        var full = QaDocPaths.EvidenceFile(Root, path);
        Assert.NotNull(full);
        Assert.StartsWith(Path.Combine(Root, "evidence") + Path.DirectorySeparatorChar, full);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("../overview.json")]
    [InlineData("..\\overview.json")]
    [InlineData("authz/../../overview.json")]
    [InlineData("authz/../../../../appsettings.json")]
    [InlineData("/etc/passwd.json")]
    [InlineData("C:\\Windows\\win.json")]
    [InlineData("authz")]
    [InlineData("authz/")]
    [InlineData("authz/sweep-GET.jsonl")]
    [InlineData("a.exe")]
    [InlineData("a.png.")]
    [InlineData("a\0.png")]
    public void EvidenceFile_RefusesTraversalAndOtherTypes(string? path) => Assert.Null(QaDocPaths.EvidenceFile(Root, path));
}

public class QaDocsControllerTests : IDisposable
{
    private sealed class Env : Microsoft.AspNetCore.Hosting.IWebHostEnvironment
    {
        public string WebRootPath { get; set; } = "";
        public Microsoft.Extensions.FileProviders.IFileProvider WebRootFileProvider { get; set; } = new Microsoft.Extensions.FileProviders.NullFileProvider();
        public string ApplicationName { get; set; } = "test";
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = new Microsoft.Extensions.FileProviders.NullFileProvider();
        public string ContentRootPath { get; set; } = "";
        public string EnvironmentName { get; set; } = "Test";
    }

    private readonly string _root = Path.Combine(Path.GetTempPath(), "qa-docs-test-" + Guid.NewGuid().ToString("N"));

    public QaDocsControllerTests()
    {
        var evidence = Path.Combine(_root, "App_Data", "qa-docs", "evidence", "authz");
        Directory.CreateDirectory(evidence);
        File.WriteAllText(Path.Combine(_root, "App_Data", "qa-docs", "overview.json"), "{}");
        File.WriteAllText(Path.Combine(evidence, "a.png"), "x");
        File.WriteAllText(Path.Combine(_root, "appsettings.json"), "{}");
    }

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private QaDocsController As(string roles) => new(new Env { ContentRootPath = _root })
    {
        ControllerContext = new Microsoft.AspNetCore.Mvc.ControllerContext
        {
            HttpContext = new Microsoft.AspNetCore.Http.DefaultHttpContext
            {
                User = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity(new[] { new System.Security.Claims.Claim("roles", roles) }, "test")),
            },
        },
    };

    [Theory]
    [InlineData("Member")]
    [InlineData("Admin")]
    [InlineData("DistrictAdmin,ClubAdmin")]
    [InlineData("")]
    public void AnyoneButSuperAdmin_Gets403_AndNoFile(string roles)
    {
        var c = As(roles);
        Assert.Equal(403, Assert.IsType<Microsoft.AspNetCore.Mvc.ObjectResult>(c.GetDoc("overview")).StatusCode);
        Assert.Equal(403, Assert.IsType<Microsoft.AspNetCore.Mvc.ObjectResult>(c.GetEvidence("authz/a.png")).StatusCode);
        Assert.Equal("private, no-store", c.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public void SuperAdmin_GetsTheFiles_And404ForMissingOrOutsideOnes()
    {
        var c = As("SuperAdmin");
        Assert.Equal("application/json", Assert.IsType<Microsoft.AspNetCore.Mvc.PhysicalFileResult>(c.GetDoc("overview")).ContentType);
        Assert.Equal("image/png", Assert.IsType<Microsoft.AspNetCore.Mvc.PhysicalFileResult>(c.GetEvidence("authz/a.png")).ContentType);
        Assert.Equal("private, no-store", c.Response.Headers.CacheControl.ToString());
        Assert.IsType<Microsoft.AspNetCore.Mvc.NotFoundResult>(c.GetDoc("missing"));
        Assert.IsType<Microsoft.AspNetCore.Mvc.NotFoundResult>(c.GetDoc("evidence"));
        Assert.IsType<Microsoft.AspNetCore.Mvc.NotFoundResult>(c.GetEvidence("authz/missing.png"));
        Assert.IsType<Microsoft.AspNetCore.Mvc.NotFoundResult>(c.GetEvidence("authz"));
        Assert.IsType<Microsoft.AspNetCore.Mvc.NotFoundResult>(c.GetEvidence("../overview.json"));
        Assert.IsType<Microsoft.AspNetCore.Mvc.NotFoundResult>(c.GetEvidence("../../../appsettings.json"));
    }
}
