using System.Reflection;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;

namespace RotaryApi.Services;

/// <summary>
/// SEC-API-002: the one limit on how many rows a list action hands out per request. Before this, pageSize came
/// straight from the query string, so one call could return a whole table (all 31,758 clubs, 15.5 MB).
/// </summary>
public static class PageClamp
{
    public const int Max = 100;

    /// <summary>For lists the URL already ties to one club or district (api/clubs/{id}/…, api/districts/{id}/…,
    /// which ScopeWriteGuardMiddleware authorises): pickers and exports there load the tenant's full list.</summary>
    public const int TenantMax = 10000;

    /// <summary>Upper bound only: many actions read a value below 1 as "use my default", so it is left as sent.</summary>
    public static int Size(int pageSize, int max = Max) => Math.Min(pageSize, max);

    public static int Page(int page) => Math.Max(page, 1);

    private static readonly Regex TenantPath = new(@"^/api/(clubs|districts)/\d+/", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>The ceiling for one request: the action's own <see cref="MaxPageSizeAttribute"/>, else by path.</summary>
    public static int MaxFor(string? path, int? actionMax) =>
        actionMax ?? (TenantPath.IsMatch(path ?? "") ? TenantMax : Max);
}

/// <summary>An action whose list is bounded some other way states its own ceiling (and why, in a comment).</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class MaxPageSizeAttribute : Attribute
{
    public MaxPageSizeAttribute(int max) => Max = max;
    public int Max { get; }
}

/// <summary>Global filter: clamps the page / pageSize / limit / take arguments of every controller action.</summary>
public sealed class PageClampFilter : IActionFilter
{
    private static readonly string[] SizeNames = { "pageSize", "limit", "take" };

    public void OnActionExecuting(ActionExecutingContext context)
    {
        var args = context.ActionArguments;
        var max = PageClamp.MaxFor(context.HttpContext.Request.Path.Value,
            (context.ActionDescriptor as ControllerActionDescriptor)?.MethodInfo.GetCustomAttribute<MaxPageSizeAttribute>()?.Max);
        foreach (var key in args.Keys.ToList())
        {
            if (args[key] is not int value) continue;
            if (SizeNames.Contains(key, StringComparer.OrdinalIgnoreCase)) args[key] = PageClamp.Size(value, max);
            else if (key.Equals("page", StringComparison.OrdinalIgnoreCase)) args[key] = PageClamp.Page(value);
        }
    }

    public void OnActionExecuted(ActionExecutedContext context) { }
}
