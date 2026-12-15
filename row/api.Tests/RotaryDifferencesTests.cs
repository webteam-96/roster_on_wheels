using RotaryApi.Services;
using static RotaryApi.Services.RotaryDifferences;

namespace RotaryApi.Tests;

public class RotaryDifferencesTests
{
    private static Person Ours() => new() { Name = "Asha Rao", Email = "asha@example.org", Mobile = "9876543210", BirthDate = new(1980, 2, 1), Gender = "Female", JoinedDate = new(2020, 7, 1) };
    private static RotaryPerson Theirs() => new() { Name = "ASHA  Rao", Email = "Asha@Example.org", Mobile = "+91 98765-43210", BirthDate = "02/01/1980", Gender = "F", AdmissionDate = new(2020, 7, 1) };

    [Fact]
    public void Case_spacing_country_code_and_short_gender_are_not_differences() => Assert.Empty(Compare(Ours(), Theirs()));

    [Fact]
    public void A_value_Rotary_does_not_have_is_not_a_difference() => Assert.Empty(Compare(Ours(), new RotaryPerson()));

    [Fact]
    public void A_birthday_without_its_year_is_not_offered()
    {
        var r = Theirs(); r.BirthDate = "02/01/1900";
        Assert.Empty(Compare(new Person { Name = "Asha Rao", Email = "asha@example.org", Mobile = "9876543210", Gender = "Female", JoinedDate = new(2020, 7, 1) }, r));
    }

    [Fact]
    public void Real_differences_are_listed_and_the_joining_date_is_only_shown()
    {
        var p = Ours(); p.Email = null; p.Mobile = "9876500000"; p.JoinedDate = new(2021, 7, 1);
        var found = Compare(p, Theirs());
        Assert.Equal(["email", "mobile", "joinedDate"], found.Select(d => d.Field));
        Assert.Equal([true, true, false], found.Select(d => d.CanAccept));
    }
}
