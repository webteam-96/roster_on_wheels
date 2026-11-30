using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.ModelBinding.Validation;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using RotaryApi.DTOs;

namespace RotaryApi.Tests;

/// The model validation ASP.NET runs on PUT /api/members/{id} before the controller (the 400 "One or more
/// validation errors occurred." the app showed, QA F07).
public class MemberUpdateBindingTests
{
    private static Microsoft.AspNetCore.Mvc.ModelBinding.ModelStateDictionary Validate(string json)
    {
        var services = new ServiceCollection().AddLogging().AddControllers().Services.BuildServiceProvider();
        var ctx = new ActionContext(new DefaultHttpContext { RequestServices = services }, new RouteData(), new ActionDescriptor());
        var dto = JsonSerializer.Deserialize<UpdateMemberDto>(json, JsonSerializerOptions.Web)!;
        services.GetRequiredService<IObjectModelValidator>().Validate(ctx, null, "", dto);
        return ctx.ModelState;
    }

    [Fact]
    public void Designation_with_a_business_address_that_has_no_country_is_accepted()
    {
        // What the app sends after typing only a Designation on the Business tab: the Business address has no country.
        var state = Validate("""
            {"memberName":"QA Member","fkPrimaryCountryId":0,"fkSecondaryCountryId":0,"designation":"QA30",
             "addresses":[{"addressType":"Business","country":null,"designation":"QA30"}],
             "familyMembers":[{"name":"Kid","relation":"Son","country":null}]}
            """);
        Assert.True(state.IsValid, string.Join("; ", state.Select(e => $"{e.Key}: {string.Join(",", e.Value!.Errors.Select(x => x.ErrorMessage))}")));
    }

    [Fact]
    public void Own_card_is_shown_in_full_even_when_details_are_hidden_from_others()
    {
        Dictionary<string, object?> Row() => new()
        {
            ["isPersonalDetailsVisible"] = 0UL, ["isFamilyDetailsVisible"] = 0UL,
            ["email"] = "me@x.org", ["primaryMobile"] = "2025550102", ["familyPhoto"] = "f.jpg",
        };
        var own = Row();
        Assert.False(RotaryApi.Services.MemberPrivacyHelper.HidePrivateDetails(own, 7, 7));
        Assert.Equal(true, own["isPersonalDetailsVisible"]);
        Assert.Equal(true, own["isFamilyDetailsVisible"]);
        Assert.Equal("2025550102", own["primaryMobile"]);

        var other = Row();
        Assert.True(RotaryApi.Services.MemberPrivacyHelper.HidePrivateDetails(other, 8, 7));
        Assert.Null(other["primaryMobile"]);
        Assert.Null(other["familyPhoto"]);
    }

    [Fact]
    public void Real_required_fields_are_still_checked_at_the_boundary()
    {
        var state = Validate("""{"memberName":"QA Member","familyMembers":[{"name":null}]}""");
        Assert.False(state.IsValid);
        Assert.Contains(state.Keys, k => k.EndsWith("Name", StringComparison.Ordinal));
    }
}
