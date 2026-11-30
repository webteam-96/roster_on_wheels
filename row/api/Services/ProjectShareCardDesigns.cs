using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using SkiaSharp;

namespace RotaryApi.Services;

// Two more looks for the 1200x630 project share card (user 2026-11-20: "2 to 3 wow designs") - same data as
// Design A (ProjectShareCardBuilder.Render), picked with ?design=b / ?design=c on the share-image URL.
//   B  "Magazine": full-width hero photo with the title over it, a band of figure tiles, facts + short description.
//   C  "Impact poster": deep navy, a huge headline figure in gold, the other figures, and a photo collage on the right.
// Photos are cropped to fill their frame (cover) with SkiaSharp, so no letterbox bars.
public static class ProjectShareCardDesigns
{
    // ROW palette (same as Design A, ProjectShareCardBuilder); no pure white (anti-slop rule 3).
    private const string Navy = "#17458F";
    private const string NavyDeep = "#1B2C42";
    private const string Gold = "#F7A81B";
    private const string GoldDeep = "#C98A12";
    private const string Ink = "#1B2C42";
    private const string Muted = "#64748B";
    private const string Paper = "#FCFDFE";
    private const string OnNavy = "#D6DFEE";      // secondary text on navy
    private const string OnNavyMuted = "#A9B8CF";
    private const int W = 1200, H = 630;

    private static ImageGenerationSettings Png => new()
    {
        ImageFormat = QuestPDF.Infrastructure.ImageFormat.Png, RasterDpi = 72, ImageCompressionQuality = ImageCompressionQuality.High,
    };

    private static List<byte[]> Photos(ProjectShareCardData d) =>
        new[] { d.PhotoBytes }.Concat(d.MorePhotos).Where(b => b != null && b.Length > 12).Select(b => b!).Take(4).ToList();

    // ── B: Magazine ─────────────────────────────────────────────────────────────────────────────────────
    public static byte[] RenderB(ProjectShareCardData d)
    {
        var photos = Photos(d);
        var hero = photos.Count > 0 ? Cover(photos[0], W, 330) : null;
        var stats = d.Stats.Where(s => !string.IsNullOrWhiteSpace(s.Value)).Take(8).ToList();
        var facts = d.Facts.Where(f => !string.IsNullOrWhiteSpace(f.Value)).Take(6).ToList();
        var place = string.Join("   ·   ", new[] { d.DateText, d.Location }.Where(s => !string.IsNullOrWhiteSpace(s)));
        var summary = Cut(d.Summary, stats.Count > 6 ? 120 : 170);

        return Document.Create(c => c.Page(page =>
        {
            page.Size(new PageSize(W, H)); page.Margin(0); page.PageColor(Paper);
            page.DefaultTextStyle(t => t.FontFamily("Lato").FontColor(Ink));
            page.Content().Column(col =>
            {
                // Hero: photo + navy veil at the bottom carrying the headline.
                col.Item().Height(330).Background(NavyDeep).Layers(l =>
                {
                    l.PrimaryLayer().Element(e => { if (hero != null) e.Image(hero).FitArea(); });
                    l.Layer().AlignBottom().Height(150).Background("#D91B2C42").PaddingHorizontal(44).PaddingVertical(18).Column(h =>
                    {
                        h.Item().Row(r =>
                        {
                            if (!string.IsNullOrWhiteSpace(d.TypeLabel))
                                r.AutoItem().Background(Gold).PaddingVertical(4).PaddingHorizontal(10)
                                 .Text(Tr(d.TypeLabel!).ToUpperInvariant()).FontSize(12).Bold().FontColor(NavyDeep).LetterSpacing(0.12f);
                            if (!string.IsNullOrWhiteSpace(d.AreaOfFocus))
                                r.AutoItem().PaddingLeft(12).AlignMiddle().Text(d.AreaOfFocus!.ToUpperInvariant())
                                 .FontSize(12).SemiBold().FontColor(Gold).LetterSpacing(0.16f);
                        });
                        h.Item().PaddingTop(8).Text(d.Title).FontSize(d.Title.Length > 50 ? 30 : 38).Bold().FontColor(Paper).LineHeight(1.05f);
                        h.Item().PaddingTop(6).Text(t =>
                        {
                            t.Span(d.ClubDisplayName).FontSize(17).SemiBold().FontColor(Gold);
                            if (!string.IsNullOrWhiteSpace(d.DistrictNumber)) t.Span("  ·  " + Tr("Rotary International District {0}", d.DistrictNumber)).FontSize(15).FontColor(OnNavy);
                            if (place.Length > 0) t.Span($"  ·  {place}").FontSize(15).FontColor(OnNavy);
                        });
                    });
                });
                // Figures: one band, every tile the same width.
                col.Item().Height(92).Background("#F1F4F8").PaddingHorizontal(32).PaddingVertical(12).Row(r =>
                {
                    var n = Math.Max(stats.Count, 1);
                    for (int i = 0; i < stats.Count; i++)
                    {
                        if (i > 0) r.ConstantItem(1).Background("#D5DCE6");
                        var s = stats[i];
                        r.RelativeItem().PaddingHorizontal(8).AlignMiddle().Column(t =>
                        {
                            t.Item().AlignCenter().Text(s.Value).FontSize(n > 6 ? 19 : 24).Bold().FontColor(Navy);
                            t.Item().AlignCenter().Text(Tr(s.Label).ToUpperInvariant()).FontSize(n > 6 ? 8.5f : 9.5f).SemiBold().FontColor(Muted).LetterSpacing(0.06f);
                        });
                    }
                });
                // Facts (3 columns) + short description.
                col.Item().Height(H - 330 - 92 - 54 - 6).PaddingHorizontal(44).PaddingVertical(12).Column(b =>
                {
                    for (int i = 0; i < facts.Count; i += 3)
                        b.Item().PaddingTop(i == 0 ? 0 : 4).Row(r =>
                        {
                            foreach (var f in facts.Skip(i).Take(3))
                                r.RelativeItem().PaddingRight(10).Text(t =>
                                {
                                    t.Span(Tr(f.Label).ToUpperInvariant() + "  ").FontSize(10).SemiBold().FontColor(GoldDeep).LetterSpacing(0.08f);
                                    t.Span(f.Value).FontSize(13).FontColor(Ink);
                                });
                            for (int k = facts.Skip(i).Take(3).Count(); k < 3; k++) r.RelativeItem();
                        });
                    if (summary.Length > 0)
                        b.Item().PaddingTop(8).Text(summary).FontSize(13.5f).Italic().FontColor(Muted).LineHeight(1.3f);
                });
                col.Item().Height(54).Background(Navy).PaddingHorizontal(28).Row(f =>
                {
                    f.RelativeItem().AlignMiddle().Text(string.IsNullOrWhiteSpace(d.FooterHost) ? Brand.ProductName : d.FooterHost)
                        .FontSize(15).SemiBold().FontColor(Paper);
                    f.AutoItem().AlignMiddle().Text(Brand.ProductName.ToUpperInvariant()).FontSize(12).SemiBold().FontColor(Gold).LetterSpacing(0.2f);
                });
                col.Item().Height(6).Background(Gold);
            });
        })).GenerateImages(Png).First();
    }

    // ── C: Impact poster ────────────────────────────────────────────────────────────────────────────────
    public static byte[] RenderC(ProjectShareCardData d)
    {
        var photos = Photos(d);
        const int RightW = 470, BodyH = H - 50;
        var stats = d.Stats.Where(s => !string.IsNullOrWhiteSpace(s.Value)).Take(8).ToList();
        // The headline figure: people served / attendance % when there, else the first figure.
        var heroIx = stats.FindIndex(s => s.Label.Contains("beneficiar", StringComparison.OrdinalIgnoreCase) || s.Label.Contains("%"));
        if (heroIx < 0) heroIx = 0;
        (string Value, string Label)? heroStat = stats.Count > 0 ? stats[heroIx] : null;
        var rest = stats.Where((_, i) => i != heroIx).ToList();
        var facts = d.Facts.Where(f => !string.IsNullOrWhiteSpace(f.Value)).Take(4).ToList();
        var place = string.Join("   ·   ", new[] { d.DateText, d.Location }.Where(s => !string.IsNullOrWhiteSpace(s)));
        var summary = Cut(d.Summary, rest.Count > 4 ? 90 : 140);

        return Document.Create(c => c.Page(page =>
        {
            page.Size(new PageSize(W, H)); page.Margin(0); page.PageColor(NavyDeep);
            page.DefaultTextStyle(t => t.FontFamily("Lato").FontColor(Paper));
            page.Content().Column(col =>
            {
                col.Item().Height(BodyH).Row(row =>
                {
                    row.RelativeItem().PaddingLeft(46).PaddingRight(34).PaddingVertical(30).AlignMiddle().Column(L =>
                    {
                        L.Item().Row(r =>
                        {
                            if (!string.IsNullOrWhiteSpace(d.TypeLabel))
                                r.AutoItem().Border(1.5f).BorderColor(Gold).PaddingVertical(4).PaddingHorizontal(10)
                                 .Text(Tr(d.TypeLabel!).ToUpperInvariant()).FontSize(11.5f).Bold().FontColor(Gold).LetterSpacing(0.14f);
                            if (!string.IsNullOrWhiteSpace(d.AreaOfFocus))
                                r.AutoItem().PaddingLeft(12).AlignMiddle().Text(d.AreaOfFocus!.ToUpperInvariant())
                                 .FontSize(11.5f).SemiBold().FontColor(OnNavyMuted).LetterSpacing(0.14f);
                        });
                        L.Item().PaddingTop(12).Text(d.Title).FontSize(d.Title.Length > 50 ? 28 : 36).Bold().FontColor(Paper).LineHeight(1.06f);
                        L.Item().PaddingTop(8).Text(t =>
                        {
                            t.Span(d.ClubDisplayName).FontSize(16).SemiBold().FontColor(Gold);
                            if (!string.IsNullOrWhiteSpace(d.DistrictNumber)) t.Span("  ·  " + Tr("Rotary International District {0}", d.DistrictNumber)).FontSize(14).FontColor(OnNavy);
                        });
                        if (place.Length > 0) L.Item().PaddingTop(2).Text(place).FontSize(13.5f).FontColor(OnNavyMuted);

                        // Headline figure + the other figures beside it.
                        L.Item().PaddingTop(16).Row(r =>
                        {
                            if (heroStat is { } hs)
                                r.ConstantItem(230).Column(hc =>
                                {
                                    hc.Item().Text(hs.Value).FontSize(hs.Value.Length > 8 ? 46 : 64).ExtraBold().FontColor(Gold).LineHeight(1f);
                                    hc.Item().Text(Tr(hs.Label).ToUpperInvariant()).FontSize(11).SemiBold().FontColor(OnNavy).LetterSpacing(0.12f);
                                });
                            r.RelativeItem().PaddingLeft(10).Column(g =>
                            {
                                for (int i = 0; i < rest.Count; i += 2)
                                    g.Item().PaddingTop(i == 0 ? 2 : 6).Row(gr =>
                                    {
                                        foreach (var s in rest.Skip(i).Take(2))
                                            gr.RelativeItem().BorderLeft(2).BorderColor(Gold).PaddingLeft(8).Column(x =>
                                            {
                                                x.Item().Text(s.Value).FontSize(18).Bold().FontColor(Paper);
                                                x.Item().Text(Tr(s.Label).ToUpperInvariant()).FontSize(8.5f).SemiBold().FontColor(OnNavyMuted).LetterSpacing(0.06f);
                                            });
                                        if (rest.Skip(i).Take(2).Count() == 1) gr.RelativeItem();
                                    });
                            });
                        });

                        for (int i = 0; i < facts.Count; i += 2)
                            L.Item().PaddingTop(i == 0 ? 14 : 3).Row(fr =>
                            {
                                foreach (var f in facts.Skip(i).Take(2))
                                    fr.RelativeItem().Text(t =>
                                    {
                                        t.Span(Tr(f.Label).ToUpperInvariant() + "  ").FontSize(9.5f).SemiBold().FontColor(Gold).LetterSpacing(0.08f);
                                        t.Span(f.Value).FontSize(12.5f).FontColor(OnNavy);
                                    });
                                if (facts.Skip(i).Take(2).Count() == 1) fr.RelativeItem();
                            });
                        if (summary.Length > 0)
                            L.Item().PaddingTop(10).Text(summary).FontSize(12.5f).Italic().FontColor(OnNavyMuted).LineHeight(1.3f);
                    });

                    // Photo collage on the right: 1 big + up to 2 small (cover-cropped).
                    row.ConstantItem(RightW).Background(Navy).Element(e => Collage(e, photos, RightW, BodyH));
                });
                col.Item().Height(50).Background(Gold).PaddingHorizontal(28).Row(f =>
                {
                    f.RelativeItem().AlignMiddle().Text(string.IsNullOrWhiteSpace(d.FooterHost) ? Brand.ProductName : d.FooterHost)
                        .FontSize(15).Bold().FontColor(NavyDeep);
                    f.AutoItem().AlignMiddle().Text(Brand.ProductName.ToUpperInvariant()).FontSize(12).Bold().FontColor(NavyDeep).LetterSpacing(0.2f);
                });
            });
        })).GenerateImages(Png).First();
    }

    private static void Collage(IContainer e, List<byte[]> photos, int w, int h)
    {
        const int gap = 6;
        if (photos.Count == 0)
        {
            e.AlignMiddle().AlignCenter().Text("ROTARY").FontSize(54).Bold().FontColor(Paper).LetterSpacing(0.18f);
            return;
        }
        if (photos.Count == 1) { e.Image(Cover(photos[0], w, h) ?? photos[0]).FitArea(); return; }
        var bigH = (int)(h * 0.62);
        var smallH = h - bigH - gap;
        e.Column(c =>
        {
            c.Item().Height(bigH).Image(Cover(photos[0], w, bigH) ?? photos[0]).FitArea();
            c.Item().Height(gap);
            var small = photos.Skip(1).Take(2).ToList();
            var sw = small.Count == 1 ? w : (w - gap) / 2;
            c.Item().Height(smallH).Row(r =>
            {
                for (int i = 0; i < small.Count; i++)
                {
                    if (i > 0) r.ConstantItem(gap);
                    var img = Cover(small[i], sw, smallH) ?? small[i];
                    r.RelativeItem().Image(img).FitArea();
                }
            });
        });
    }

    // Crop to fill w x h (centre), like CSS object-fit: cover. null = not an image Skia can read.
    internal static byte[]? Cover(byte[] src, int w, int h)
    {
        try
        {
            using var bmp = SKBitmap.Decode(src);
            if (bmp == null || bmp.Width == 0 || bmp.Height == 0) return null;
            float target = (float)w / h, have = (float)bmp.Width / bmp.Height;
            SKRectI crop = have > target
                ? SKRectI.Create((int)((bmp.Width - bmp.Height * target) / 2), 0, (int)(bmp.Height * target), bmp.Height)
                : SKRectI.Create(0, (int)((bmp.Height - bmp.Width / target) / 2), bmp.Width, (int)(bmp.Width / target));
            using var part = new SKBitmap(crop.Width, crop.Height);
            if (!bmp.ExtractSubset(part, crop)) return null;
            int ow = Math.Min(w * 2, crop.Width), oh = (int)(ow / target);   // up to 2x for a sharp card
            using var scaled = part.Resize(new SKImageInfo(ow, oh), new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));
            using var img = SKImage.FromBitmap(scaled ?? part);
            using var data = img.Encode(SKEncodedImageFormat.Jpeg, 88);
            return data.ToArray();
        }
        catch { return null; }
    }

    private static string Cut(string s, int max) => ProjectShareCardBuilder.Cut(s, max);
    private static string Tr(string english, params object[] args) => ProjectShareCardBuilder.L(english, args);
}
