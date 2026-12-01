using RotaryApi.Services;

namespace RotaryApi.Tests;

// QA 1 Dec: the AG "District Awards Scores by Club" chart was empty; each district category must land in one bar.
public class AgCitationBucketTests
{
    [Theory]
    [InlineData("Membership Growth", "membership")]
    [InlineData("TRF Giving", "trf")]
    [InlineData("The Rotary Foundation", "foundation")]
    [InlineData("Public Image", "publicImage")]
    [InlineData("New Generation Service", "youth")]
    [InlineData("Youth Service", "youth")]
    [InlineData("Club Service", "service")]
    [InlineData("Community Service", "service")]
    [InlineData("Other", null)]
    [InlineData(null, null)]
    public void CategoryLandsInOneBucket(string? category, string? bucket) =>
        Assert.Equal(bucket, AgDashboardService.CitationBucket(category));
}
