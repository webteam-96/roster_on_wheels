using System.Text;
using RotaryApi.Services;

namespace RotaryApi.Tests;

// Word report links (ported from RIZones 2026-12-02): Office files under /Documents/ go through the admin's /doc page so
// Word hands them to the browser; every other link stays as it is.
public class WordKitLinkTests
{
    private static string Decode(string id) =>
        Encoding.UTF8.GetString(Convert.FromBase64String(id.Replace('-', '+').Replace('_', '/').PadRight((id.Length + 3) / 4 * 4, '=')));

    [Fact]
    public void Office_file_under_documents_goes_through_doc_with_its_path_encoded()
    {
        var url = WordKit.OpenableUrl("https://test.example.org/api/Documents/CMR/Agenda July.docx");
        // /doc is an admin page: the admin origin when set (other tests set Brand's), else the file's own host.
        var origin = Brand.PortalOrigin.Length > 0 ? Brand.PortalOrigin : "https://test.example.org";
        Assert.StartsWith($"{origin}/doc?id=", url);
        Assert.DoesNotContain(".docx", url);                          // Word would open a link ending in .docx itself
        Assert.Equal("/api/Documents/CMR/Agenda%20July.docx", Decode(url[(url.IndexOf("id=") + 3)..]));
    }

    [Theory]
    [InlineData("https://test.example.org/api/Documents/CMR/photo.jpg")]    // not an Office file
    [InlineData("https://test.example.org/api/Uploads/report.docx")]        // not under Documents
    [InlineData("not a url")]
    public void Other_links_are_left_alone(string url) => Assert.Equal(url, WordKit.OpenableUrl(url));
}
