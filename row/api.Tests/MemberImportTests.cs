using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Tests;

public class MemberImportTests
{
    private static readonly MemberImportService.Country[] Countries = { new(1, "United Kingdom", "GB", "+44"), new(2, "Germany", "DE", "+49") };
    private static (MemberImportPreviewRowDto Row, CreateMemberDto? Value) Parse(MemberImportRowDto r) =>
        MemberImportService.Parse(r, 7, Countries, "United Kingdom", new DateTime(2026, 12, 15));

    [Fact]
    public void A_full_row_becomes_a_member_of_the_club()
    {
        var (p, d) = Parse(new() { Row = 2, Name = " Ana Example ", Email = "Ana@Example.org", Mobile = "0049 151 234567", Country = "de",
            RotaryId = "123", JoinedDate = "2024-07-31", BirthDate = "1975-01-02", Gender = "f", Classification = "Law", Honorary = "Yes" });
        Assert.Equal("new", p.Status);
        Assert.Equal(("Ana Example", "ana@example.org", "151234567", 2), (d!.MemberName, d.EmailId, d.PrimaryMobileNumber, d.FkPrimaryCountryId));
        Assert.Equal((7, new DateTime(2024, 7, 31), "Female", true), (d.ClubId!.Value, d.JoinedDate!.Value, d.Gender!, d.IsHonoraryMember));
    }

    [Fact]
    public void Without_a_country_the_clubs_country_is_used() =>
        Assert.Equal(("7700900123", 1), (Parse(new() { Name = "A", Mobile = "+447700900123" }).Value!.PrimaryMobileNumber!, Parse(new() { Name = "A", Mobile = "+447700900123" }).Value!.FkPrimaryCountryId));

    [Theory]
    [InlineData("", "a@b.org", null, null, null)]          // no name
    [InlineData("A", null, null, null, null)]              // no way to sign in
    [InlineData("A", "not-an-email", null, null, null)]
    [InlineData("A", "a@b", null, null, null)]
    [InlineData("A", null, "12ab567", null, null)]
    [InlineData("A", null, "123", null, null)]
    [InlineData("A", "a@b.org", null, "Atlantis", null)]
    [InlineData("A", "a@b.org", null, null, "31/07/2024")] // day or month first: never guessed
    [InlineData("A", "a@b.org", null, null, "2030-01-01")]
    public void A_bad_row_says_why(string name, string? email, string? mobile, string? country, string? joined)
    {
        var (p, d) = Parse(new() { Name = name, Email = email, Mobile = mobile, Country = country, JoinedDate = joined });
        Assert.Null(d);
        Assert.Equal("invalid", p.Status);
        Assert.False(string.IsNullOrEmpty(p.Reason));
    }

    [Fact]
    public void Existing_members_and_repeated_rows_are_duplicates()
    {
        var rows = new[]
        {
            Parse(new() { Row = 2, Name = "A", Email = "a@example.org" }),
            Parse(new() { Row = 3, Name = "B", Email = "A@example.org" }),
            Parse(new() { Row = 4, Name = "C", Email = "c@example.org", Mobile = "7700900999" }),
            Parse(new() { Row = 5, Name = "D", Email = "d@example.org" }),
        }.ToList();
        var done = MemberImportService.MarkDuplicates(rows, new[] { new MemberImportService.Holder("Carl", "Club X", null, "7700900999", null) });
        Assert.Equal(new[] { "new", "duplicate", "duplicate", "new" }, done.Select(r => r.Row.Status));
        Assert.Equal("Same email as row 2", done[1].Row.Reason);
        Assert.Equal("Same mobile number as Carl, Club X", done[2].Row.Reason);
        Assert.Null(done[2].Value);
    }
}
