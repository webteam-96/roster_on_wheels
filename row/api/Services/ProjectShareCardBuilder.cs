using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace RotaryApi.Services;

// Data the share card needs. Everything is pre-truncated/normalised by the caller
// (PublicProjectShareController) so this file only lays pixels out.
public sealed class ProjectShareCardData
{
    public string Title { get; set; } = "";
    public string ClubDisplayName { get; set; } = "";   // "Rotary Club of Burhanpur"
    public string DistrictNumber { get; set; } = "";    // "3040"
    public string? AreaOfFocus { get; set; }            // eyebrow line ("Disease prevention and treatment")
    public string Summary { get; set; } = "";           // truncated description
    public string FooterHost { get; set; } = "";        // host of the share URL ("club.example.org")
    public byte[]? PhotoBytes { get; set; }             // primary project photo, or null
    public string PanelLabel { get; set; } = "SERVICE PROJECT"; // under "ROTARY" when there is no photo (spotlight cards: "SPOTLIGHT")
    public List<byte[]> MorePhotos { get; set; } = new();  // the other photos (strip under the main one), max 3
    // Project details (user 2026-11-20): only the fields that belong to the project's type are filled -
    // a Club Service MEETING has meeting type / attendance (never cost or beneficiaries), a service project has its
    // figures. Empty values are simply not drawn.
    public string? TypeLabel { get; set; }              // badge: "Club Meeting", "Community Service", ...
    public string? DateText { get; set; }               // "13 Aug 2026"
    public string? Location { get; set; }
    public List<(string Value, string Label)> Stats { get; set; } = new();   // the big figures, at most 4
    public List<(string Label, string Value)> Facts { get; set; } = new();   // small "Label: value" lines, at most 3
}

// Renders the 1200x630 social-preview ("Open Graph") card for a project share link.
//
// WHY QuestPDF: the repo already ships QuestPDF 2026.6.1 for the CMR PDF export, and that
// package bundles its own native Skia binaries (runtimes/{win,linux,osx}-*/native/QuestPdfSkia)
// plus the Lato font. GenerateImages() rasterises a page straight to PNG, so a share image
// needs NO new NuGet dependency — no SkiaSharp, no ImageSharp, no System.Drawing.
//
// 1200x630 at 72 DPI => a page sized 1200x630 points rasterises to exactly 1200x630 px, which
// is the standard OG/Twitter "summary_large_image" ratio (1.91:1) that chat apps, Facebook,
// LinkedIn and X all crop from.
//
// Design v2 (user 2026-11-20, "excellent design, all details"): photo panel on the left with the project-type
// badge; on the right the eyebrow (area of focus), headline, club + district, date + place, a row of figure tiles
// (meeting: attendance; service project: cost / people served / volunteer hours / Rotarians ...), up to three facts,
// a short summary, and a navy footer with the link host. Every block is optional and drawn only when it has data.
public static class ProjectShareCardBuilder
{
    private const string Navy = "#17458F";     // Rotary "Royal Blue" family — matches the public site
    private const string NavyDeep = "#1B2C42";
    private const string Gold = "#F7A81B";
    private const string Ink = "#1B2C42";
    private const string Muted = "#64748B";
    private const string Tile = "#F1F4F8";      // figure tiles: a tonal step off the paper, no shadow
    private const string Paper = "#FCFDFE";

    private const int CardWidth = 1200;
    private const int CardHeight = 630;
    private const int PhotoPanelWidth = 440;
    private const int FooterHeight = 54;
    private const int GoldRule = 8;
    private const int BodyHeight = CardHeight - FooterHeight - GoldRule;   // 568
    private const int StripHeight = 126;

    private static bool _init;

    private static void EnsureInit()
    {
        if (_init) return;
        QuestPDF.Settings.License = LicenseType.Community;
        // Club names / descriptions carry Devanagari, Gujarati, Tamil, Sinhala… Lato has no
        // glyphs for those, and with this check ON QuestPDF throws instead of rendering. A share
        // card must never 500 because of a script it can't draw — fall back to whatever the OS
        // font stack can supply (Settings.UseEnvironmentFonts stays at its default: true).
        // Relaxing a throw can't break the existing CMR PDF export, which never relied on it.
        QuestPDF.Settings.CheckIfAllTextGlyphsAreAvailable = false;
        _init = true;
    }

    // Design pick (user 2026-11-20): "a" (this file, default), "b" Magazine, "c" Impact poster (ProjectShareCardDesigns).
    public static byte[] Render(ProjectShareCardData d, string? design)
    {
        EnsureInit();
        return (design ?? "").Trim().ToLowerInvariant() switch
        {
            "b" => ProjectShareCardDesigns.RenderB(d),
            "c" => ProjectShareCardDesigns.RenderC(d),
            _ => Render(d),
        };
    }

    public static byte[] Render(ProjectShareCardData d)
    {
        EnsureInit();

        var photo = LooksLikeImage(d.PhotoBytes) ? d.PhotoBytes : null;
        // Everything the project has (user 2026-11-20): up to 8 figure tiles (2 rows of 4), up to 4 facts, and ALWAYS a
        // short description - shorter when the card is full, so nothing overflows the 1200x630 card.
        // Every form field (user 2026-11-20): up to 8 figure tiles (3 per row when 6 or fewer, else 4), up to 6 facts
        // in two columns, ALWAYS a short description (shorter when the card is full) - nothing overflows 1200x630.
        var stats = d.Stats.Where(s => !string.IsNullOrWhiteSpace(s.Value)).Take(8).ToList();
        var facts = d.Facts.Where(f => !string.IsNullOrWhiteSpace(f.Value)).Take(6).ToList();
        var perRow = stats.Count <= 3 ? Math.Max(stats.Count, 1) : stats.Count <= 6 ? 3 : 4;
        var rows = stats.Chunk(perRow).ToList();
        var factRows = (facts.Count + 1) / 2;
        var load = rows.Count * 2 + factRows;
        var summaryMax = load <= 2 ? 200 : load <= 4 ? 140 : load <= 6 ? 110 : 90;
        var summary = Cut(d.Summary, summaryMax);
        var more = d.MorePhotos.Where(LooksLikeImage).Take(3).ToList();
        var place = string.Join("   ·   ", new[] { d.DateText, d.Location }.Where(s => !string.IsNullOrWhiteSpace(s)));

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(new PageSize(CardWidth, CardHeight));
                page.Margin(0);
                page.PageColor(Paper);
                page.DefaultTextStyle(t => t.FontFamily("Lato").FontColor(Ink));

                page.Content().Column(outer =>
                {
                    outer.Item().Height(CardHeight - FooterHeight - GoldRule).Row(row =>
                    {
                        // ── Left: the project's primary photo on a navy mat + the type badge ──────
                        row.ConstantItem(PhotoPanelWidth).Background(NavyDeep).Layers(layers =>
                        {
                            layers.PrimaryLayer().Column(pc =>
                            {
                              // Fixed heights: main photo + a 120px strip of the other photos (overflow would push the footer off).
                              pc.Item().Height(more.Count > 0 ? BodyHeight - StripHeight : BodyHeight).Element(cell =>
                              {
                                if (photo != null)
                                    // FitArea letterboxes onto the navy mat rather than distorting the
                                    // photo — project photos arrive at every aspect ratio.
                                    cell.AlignMiddle().AlignCenter().Image(photo).FitArea();
                                else
                                    cell.AlignMiddle().AlignCenter().Padding(40).Column(c =>
                                    {
                                        c.Item().AlignCenter().Text("ROTARY")
                                            .FontSize(58).Bold().FontColor(Paper).LetterSpacing(0.18f);
                                        c.Item().PaddingTop(14).AlignCenter().Width(150).Height(4).Background(Gold);
                                        c.Item().PaddingTop(16).AlignCenter().Text(L(d.PanelLabel))
                                            .FontSize(15).SemiBold().FontColor(Gold).LetterSpacing(0.26f);
                                    });
                              });
                              // The project's other photos, side by side under the main one.
                              if (more.Count > 0)
                                  pc.Item().Height(StripHeight).PaddingTop(6).Row(strip =>
                                  {
                                      for (int i = 0; i < more.Count; i++)
                                      {
                                          if (i > 0) strip.ConstantItem(6);
                                          var img = more[i];
                                          strip.RelativeItem().Background(Navy).AlignMiddle().AlignCenter().Image(img).FitArea();
                                      }
                                  });
                            });
                            if (!string.IsNullOrWhiteSpace(d.TypeLabel))
                                layers.Layer().AlignLeft().AlignTop().Padding(22).Element(b =>
                                    b.Background(Gold).PaddingVertical(7).PaddingHorizontal(14)
                                     .Text(L(d.TypeLabel!).ToUpperInvariant()).FontSize(13).Bold().FontColor(NavyDeep).LetterSpacing(0.14f));
                        });

                        // ── Right: the words ──────────────────────────────────────────────────────
                        row.RelativeItem().Background(Paper).PaddingTop(26).PaddingBottom(18).PaddingHorizontal(40)
                           .AlignMiddle().Column(col =>
                        {
                            if (!string.IsNullOrWhiteSpace(d.AreaOfFocus))
                                col.Item().PaddingBottom(10).Text(d.AreaOfFocus!.ToUpperInvariant())
                                    .FontSize(13).SemiBold().FontColor(Gold).LetterSpacing(0.2f);

                            col.Item().Text(d.Title)
                                .FontSize(TitleFontSize(d.Title, stats.Count > 0)).Bold().FontColor(Navy).LineHeight(1.1f);

                            col.Item().PaddingTop(10).Width(84).Height(4).Background(Gold);

                            col.Item().PaddingTop(12).Text(text =>
                            {
                                text.Span(d.ClubDisplayName).FontSize(19).SemiBold().FontColor(Ink);
                                if (!string.IsNullOrWhiteSpace(d.DistrictNumber))
                                    text.Span("   ·   " + L("Rotary International District {0}", d.DistrictNumber)).FontSize(16).FontColor(Muted);
                            });

                            if (place.Length > 0)
                                col.Item().PaddingTop(4).Text(place).FontSize(15).FontColor(Muted);

                            // The big figures - one tile each, 4 per row (a short row keeps tiles the same width).
                            var two = rows.Count > 1;
                            for (int ri = 0; ri < rows.Count; ri++)
                            {
                                var rowStats = rows[ri];
                                col.Item().PaddingTop(ri == 0 ? 12 : 8).Row(r =>
                                {
                                    for (int i = 0; i < perRow; i++)
                                    {
                                        if (i > 0) r.ConstantItem(10);
                                        if (i >= rowStats.Length) { r.RelativeItem(); continue; }
                                        var s = rowStats[i];
                                        r.RelativeItem().Background(Tile).BorderTop(3).BorderColor(Gold)
                                            .PaddingVertical(two ? 6 : 10).PaddingHorizontal(12).Column(t =>
                                            {
                                                t.Item().Text(s.Value).FontSize(StatFontSize(s.Value, two, perRow)).Bold().FontColor(Navy);
                                                t.Item().PaddingTop(1).Text(L(s.Label).ToUpperInvariant())
                                                    .FontSize(10f).SemiBold().FontColor(Muted).LetterSpacing(0.08f);
                                            });
                                    }
                                });
                            }

                            // Small facts, two per line: "PROJECT TYPE  One Time Project   FUNDING  Self Funded" ...
                            for (int fi = 0; fi < facts.Count; fi += 2)
                            {
                                var pair = facts.Skip(fi).Take(2).ToList();
                                col.Item().PaddingTop(fi == 0 ? 12 : 4).Row(fr =>
                                {
                                    foreach (var f in pair)
                                        fr.RelativeItem().PaddingRight(10).Text(text =>
                                        {
                                            text.Span(L(f.Label).ToUpperInvariant() + "  ").FontSize(10.5f).SemiBold().FontColor(Gold).LetterSpacing(0.08f);
                                            text.Span(f.Value).FontSize(13.5f).FontColor(Ink);
                                        });
                                    if (pair.Count == 1) fr.RelativeItem();
                                });
                            }

                            if (!string.IsNullOrWhiteSpace(summary))
                                col.Item().PaddingTop(10).Text(summary).FontSize(14f).Italic().FontColor(Muted).LineHeight(1.34f);
                        });
                    });

                    // ── Footer: where the link goes ─────────────────────────────────────────────────
                    outer.Item().Height(FooterHeight).Background(Navy).PaddingHorizontal(28).Row(f =>
                    {
                        f.RelativeItem().AlignMiddle().Text(string.IsNullOrWhiteSpace(d.FooterHost) ? Brand.ProductName : d.FooterHost)
                            .FontSize(15).SemiBold().FontColor(Paper).LetterSpacing(0.04f);
                        f.AutoItem().AlignMiddle().Text(Brand.ProductName.ToUpperInvariant())
                            .FontSize(12).SemiBold().FontColor(Gold).LetterSpacing(0.2f);
                    });
                    outer.Item().Height(GoldRule).Background(Gold);
                });
            });
        });

        var settings = new ImageGenerationSettings
        {
            ImageFormat = QuestPDF.Infrastructure.ImageFormat.Png,
            RasterDpi = 72,                                   // 1 pt == 1 px => exactly 1200x630
            ImageCompressionQuality = ImageCompressionQuality.High,
        };

        // Content is pre-truncated to fit, but if a pathological string still overflows QuestPDF
        // paginates instead of throwing — take page 1, which is the 1200x630 card.
        return doc.GenerateImages(settings).First();
    }

    // Long titles step down; with figure tiles below, the headline is a little smaller.
    private static float TitleFontSize(string title, bool withStats) => (title.Length, withStats) switch
    {
        (<= 34, false) => 42f,
        (<= 34, true) => 34f,
        (<= 60, false) => 34f,
        (<= 60, true) => 28f,
        (<= 84, _) => 25f,
        _ => 22f,
    };

    private static float StatFontSize(string value, bool twoRows, int perRow) =>
        perRow <= 3 ? (twoRows ? (value.Length > 10 ? 18f : 22f) : (value.Length > 10 ? 20f : 25f))
                    : (twoRows ? (value.Length > 9 ? 16f : 20f) : (value.Length > 9 ? 18f : 23f));

    // The card's fixed labels in the caller's MessageCulture (S5); the keys are the English text.
    internal static string L(string english, params object[] args) =>
        RotaryApi.Services.Localization.DbStringLocalizer.Instance[english, args].Value;

    internal static string Cut(string s, int max)
    {
        s = (s ?? "").Trim();
        if (s.Length <= max) return s;
        var cut = s[..max];
        var sp = cut.LastIndexOf(' ');
        return (sp > max / 2 ? cut[..sp] : cut).TrimEnd(',', '.', ';', ':', '-', ' ') + "…";
    }

    internal static bool LooksLikeImage(byte[]? b)
    {
        if (b == null || b.Length < 12) return false;
        if (b[0] == 0xFF && b[1] == 0xD8) return true;                                   // JPEG
        if (b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return true;   // PNG
        if (b[0] == 0x47 && b[1] == 0x49 && b[2] == 0x46) return true;                   // GIF
        if (b[0] == 0x42 && b[1] == 0x4D) return true;                                   // BMP
        if (b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 &&              // RIFF....WEBP
            b[8] == 0x57 && b[9] == 0x45 && b[10] == 0x42 && b[11] == 0x50) return true;
        return false;
    }
}
