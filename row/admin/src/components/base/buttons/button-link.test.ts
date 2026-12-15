import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ButtonLink } from "./button";

// Help Centre article links (/help/<slug>) open the website in a new tab: no /admin base path in front.
describe("ButtonLink", () => {
  it("keeps a new-tab root path as it is", () => {
    const html = renderToStaticMarkup(
      createElement(ButtonLink, { href: "/help/sign-in-to-row", target: "_blank", rel: "noreferrer" }, "Open"),
    );
    expect(html).toContain('href="/help/sign-in-to-row"');
    expect(html).toContain('target="_blank"');
  });
});
