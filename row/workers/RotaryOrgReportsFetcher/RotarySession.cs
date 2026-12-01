using System.Text.RegularExpressions;
using Microsoft.Playwright;

namespace RotaryOrgReportsFetcher;

public enum LoginFailure { BadCredentials, Mfa, Other }

public sealed class RotaryLoginException(LoginFailure kind, string message) : Exception(message)
{
    public LoginFailure Kind { get; } = kind;
}

// A signed-in My Rotary browser (one login). Signs in exactly like a person (my.rotary.org -> id.rotary.org ->
// rcc.rotary.org), the same way as RccGoalsFetcher. READ-ONLY: it only opens report pages and downloads the
// Excel Rotary.org offers; nothing is ever written to Rotary.org. The password is only typed into Rotary's own
// sign-in page and never logged.
public sealed class RotarySession : IAsyncDisposable
{
    private readonly Settings _s;
    private readonly string _email, _password;
    private IPlaywright? _pw;
    private IBrowser? _browser;
    public IBrowserContext Context { get; private set; } = null!;
    private int _loginCount;

    public RotarySession(Settings s, string email, string password) { _s = s; _email = email; _password = password; }

    public async Task LoginAsync()
    {
        _loginCount++;
        if (Context != null) { try { await Context.CloseAsync(); } catch { } }
        _pw ??= await Playwright.CreateAsync();
        if (_browser == null)
        {
            // Background run (Task Scheduler as SYSTEM, 2026-11-25): Edge closed at once ("browser has been closed").
            // These switches let it start without a desktop / user profile.
            var opts = new BrowserTypeLaunchOptions
            {
                Headless = _s.Headless,
                Args = new[] { "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--no-first-run", "--no-default-browser-check" },
            };
            if (!string.IsNullOrWhiteSpace(_s.BrowserChannel)) opts.Channel = _s.BrowserChannel;
            Log.Info($"Starting the browser ({(string.IsNullOrWhiteSpace(_s.BrowserChannel) ? "chromium" : _s.BrowserChannel)}, user {Environment.UserName})...");
            _browser = await _pw.Chromium.LaunchAsync(opts);
        }
        Context = await _browser.NewContextAsync(new BrowserNewContextOptions
        {
            Locale = "en-US", AcceptDownloads = true, ViewportSize = new ViewportSize { Width = 1600, Height = 1000 },
        });
        var page = await Context.NewPageAsync();

        Log.Info($"Signing in to My Rotary (attempt {_loginCount})...");
        await page.GotoAsync(_s.LoginUrl, new PageGotoOptions { Timeout = 120_000, WaitUntil = WaitUntilState.Commit });
        var (frame, email) = await FindEmailBoxAsync(page, TimeSpan.FromSeconds(120))
            ?? throw new RotaryLoginException(LoginFailure.Other, $"My Rotary sign-in form not found (page: {UrlOnly(page.Url)}). Run with --show-browser to see the page.");
        await email.FillAsync(_email);

        var pwd = frame.Locator("input[type='password']").First;
        if (!await pwd.IsVisibleAsync())
        {
            var next = frame.GetByRole(AriaRole.Button, new FrameGetByRoleOptions { NameRegex = new Regex("^(next|continue)$", RegexOptions.IgnoreCase) });
            if (await next.CountAsync() > 0) await next.First.ClickAsync();
        }
        try { await pwd.WaitForAsync(new LocatorWaitForOptions { Timeout = 60_000 }); }
        catch (TimeoutException)
        {
            if (await DetectProblemAsync(page) is { } p) throw new RotaryLoginException(p.Kind, p.Message);
            throw new RotaryLoginException(LoginFailure.Other, $"Password box did not appear on the sign-in page (page: {UrlOnly(page.Url)}).");
        }
        await pwd.FillAsync(_password);

        // Signed in = Rotary Club Central's own API answers (the same proof RccGoalsFetcher uses).
        var firstOk = page.WaitForResponseAsync(
            r => r.Url.Contains("rcc.rotary.org/v1/", StringComparison.OrdinalIgnoreCase) && r.Status == 200,
            new PageWaitForResponseOptions { Timeout = 180_000 });
        var signIn = frame.GetByRole(AriaRole.Button, new FrameGetByRoleOptions { NameRegex = new Regex("^(sign in|log in|login|verify)$", RegexOptions.IgnoreCase) });
        if (await signIn.CountAsync() > 0) await signIn.First.ClickAsync();
        else await frame.Locator("button[type='submit'], input[type='submit']").First.ClickAsync();

        var clickedAt = DateTime.UtcNow;
        while (!firstOk.IsCompleted)
        {
            await Task.WhenAny(firstOk, Task.Delay(1500));
            if (firstOk.IsCompleted || DateTime.UtcNow - clickedAt < TimeSpan.FromSeconds(3)) continue;
            if (await DetectProblemAsync(page) is { } p) throw new RotaryLoginException(p.Kind, p.Message);
        }
        try { await firstOk; }
        catch (TimeoutException)
        {
            if (await DetectProblemAsync(page) is { } p) throw new RotaryLoginException(p.Kind, p.Message);
            throw new RotaryLoginException(LoginFailure.Other, $"Sign-in did not reach Rotary Club Central (stopped at {UrlOnly(page.Url)}).");
        }
        await page.CloseAsync();
        Log.Info("Signed in.");
    }

    /// True when a page has been sent back to the sign-in form (session expired).
    public static bool IsLoginPage(string url) =>
        url.Contains("id.rotary.org", StringComparison.OrdinalIgnoreCase) || url.Contains("/user/login", StringComparison.OrdinalIgnoreCase)
        || url.Contains("okta", StringComparison.OrdinalIgnoreCase);

    /// True when the page shows the my.rotary.org "Sign in" form / header "Sign In" (2026-11-26: after ~1 hour the
    /// my.rotary.org session ended and every Membership & Foundation report opened the Sign in form, same address).
    public static async Task<bool> IsSignedOutAsync(IPage page)
    {
        if (IsLoginPage(page.Url)) return true;
        try
        {
            if (await page.GetByText("Login email address").First.IsVisibleAsync()) return true;
            if (page.Url.Contains("my.rotary.org", StringComparison.OrdinalIgnoreCase)
                && await page.GetByText("Sign In", new PageGetByTextOptions { Exact = true }).First.IsVisibleAsync()) return true;
        }
        catch { }
        return false;
    }

    public enum SignInCheck { SignedIn, SignedInNow, SignedOut }

    /// 2026-11-26: right after a sign-in, my.rotary.org report pages first show the header "Sign In" while they load and
    /// then the signed-in header - checking at once said "signed out" every time (endless sign-ins on report #62).
    /// So: wait up to ~12 s for the page to settle; still signed out -> click the page's own "Sign In" (the Rotary
    /// session is still valid, so it signs in by itself, no password); only if that fails is it really signed out.
    public static async Task<SignInCheck> CheckSignedInAsync(IPage page)
    {
        if (!await IsSignedOutAsync(page)) return SignInCheck.SignedIn;
        for (var i = 0; i < 6; i++)
        {
            await page.WaitForTimeoutAsync(2000);
            if (!await IsSignedOutAsync(page)) return SignInCheck.SignedIn;
        }
        try
        {
            var link = page.GetByText("Sign In", new PageGetByTextOptions { Exact = true }).First;
            if (await link.IsVisibleAsync())
            {
                Log.Info("    my.rotary.org shows 'Sign In' - clicking it (uses the current Rotary sign-in).");
                await link.ClickAsync(new LocatorClickOptions { Timeout = 10_000 });
                for (var i = 0; i < 15; i++)
                {
                    await page.WaitForTimeoutAsync(2000);
                    if (!await IsSignedOutAsync(page) && !page.Url.Contains("signin", StringComparison.OrdinalIgnoreCase)) return SignInCheck.SignedInNow;
                }
            }
        }
        catch { }
        return await IsSignedOutAsync(page) ? SignInCheck.SignedOut : SignInCheck.SignedInNow;
    }

    // ── sign-in problem detection (same rules as RccGoalsFetcher) ──
    private static readonly Regex BadCredText = new(
        @"incorrect|invalid (user|e-?mail|password|credentials|login)|unable to sign in|sign[- ]?in failed|authentication failed|" +
        @"not (be )?recogni[sz]ed|no account|does not match|wrong (e-?mail|password)|locked|do(es)? not exist", RegexOptions.IgnoreCase);
    private static readonly Regex MfaText = new(
        @"verify (it'?s you|with your (e-?mail|phone)|with okta)|verification (code|e-?mail)|enter (the |a |your )?(\d+[- ]digit )?code|" +
        @"security method|authenticator|okta verify|send me (an e-?mail|a code)|we (just )?sent|check your e-?mail|multi-?factor|" +
        @"two-?step|2-?step|set up (security|multifactor)|one-?time (code|pass)", RegexOptions.IgnoreCase);
    private const string ErrorBoxCss = ".o-form-error-container, .okta-form-infobox-error, .infobox-error, .o-form-input-error, " +
                                       "[role='alert'], .messages--error, .alert-danger, .error-message, .form-error";
    private const string CodeBoxCss = "input[name='credentials.passcode'], input[autocomplete='one-time-code'], input[name='verificationCode'], " +
                                      "input[name*='otp' i], input[name*='passcode' i]";

    private static async Task<(LoginFailure Kind, string Message)?> DetectProblemAsync(IPage page)
    {
        try
        {
            if (page.Url.Contains("rcc.rotary.org", StringComparison.OrdinalIgnoreCase)) return null;
            var pwdVisible = false;
            foreach (var f in page.Frames)
            {
                try
                {
                    var errs = f.Locator(ErrorBoxCss);
                    var n = Math.Min(await errs.CountAsync(), 10);
                    for (var i = 0; i < n; i++)
                    {
                        var e = errs.Nth(i);
                        if (!await e.IsVisibleAsync()) continue;
                        var t = Clean(await e.InnerTextAsync(new LocatorInnerTextOptions { Timeout = 2000 }));
                        if (t != "" && BadCredText.IsMatch(t)) return (LoginFailure.BadCredentials, "Rotary.org refused the email / password: " + Trunc(t, 200));
                    }
                    var pw = f.Locator("input[type='password']");
                    if (await pw.CountAsync() > 0 && await pw.First.IsVisibleAsync()) pwdVisible = true;
                }
                catch { }
            }
            if (pwdVisible) return null;
            foreach (var f in page.Frames)
            {
                try
                {
                    var code = f.Locator(CodeBoxCss);
                    if (await code.CountAsync() > 0 && await code.First.IsVisibleAsync())
                        return (LoginFailure.Mfa, "Rotary.org asks for an extra verification code for this login.");
                    var body = f.Locator("body");
                    if (await body.CountAsync() == 0) continue;
                    var text = Clean(await body.First.InnerTextAsync(new LocatorInnerTextOptions { Timeout = 2000 }));
                    if (text.Length > 4000) text = text[..4000];
                    var m = MfaText.Match(text);
                    if (m.Success) return (LoginFailure.Mfa, $"Rotary.org asks for an extra verification step for this login (\"{Trunc(m.Value, 60)}\").");
                }
                catch { }
            }
        }
        catch { }
        return null;
    }

    private static async Task<(IFrame Frame, ILocator Box)?> FindEmailBoxAsync(IPage page, TimeSpan timeout)
    {
        const string css = "input[type='email'], input[autocomplete='username'], input[name='username'], input[name='identifier'], " +
                           "input[name*='mail' i], input[id*='mail' i], input[id*='username' i]";
        var until = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < until)
        {
            foreach (var f in page.Frames)
            {
                try
                {
                    foreach (var loc in new[] { f.GetByLabel(new Regex("email", RegexOptions.IgnoreCase)), f.Locator(css) })
                    {
                        var first = loc.First;
                        if (await first.CountAsync() > 0 && await first.IsVisibleAsync()) return (f, first);
                    }
                }
                catch { }
            }
            await Task.Delay(1000);
        }
        return null;
    }

    public static string Clean(string? t) => Regex.Replace(t ?? "", @"\s+", " ").Trim();
    public static string UrlOnly(string url) { var q = url.IndexOfAny(['?', '#']); return q < 0 ? url : url[..q]; }
    public static string Trunc(string s, int n) => s.Length <= n ? s : s[..n] + "...";

    public async ValueTask DisposeAsync()
    {
        try { if (Context != null) await Context.CloseAsync(); } catch { }
        try { if (_browser != null) await _browser.CloseAsync(); } catch { }
        _pw?.Dispose();
    }
}
