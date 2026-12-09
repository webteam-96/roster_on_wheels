// /doc?id=<base64url path> or /doc?f=/API/Documents/... (user 2026-12-02): the Agenda / Minutes links in our Word reports point here. Word opens a
// direct link to another Office file itself (as a server file), which fails on our server with "data not available";
// a link to this page is a normal web link, so Word hands it to the browser, and this page sends the browser on to the
// same file. Only files under the site's own Documents folder - never another site (no open redirect).

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  // id = the file path in base64url (so the link never ends in ".docx", which Word would open itself); f = plain path.
  const q = new URL(req.url).searchParams;
  let f = q.get("f") ?? "";
  const id = q.get("id");
  if (id && /^[A-Za-z0-9_-]+$/.test(id)) {
    try { f = Buffer.from(id.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"); } catch { f = ""; }
  }
  const ok = /^\/(?:api\/)?documents\/[^?#\\]+$/i.test(f) && !f.includes("..") && !f.includes("//");
  if (!ok) return new Response("File not found.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  // Relative Location: the browser stays on this site (works behind the server's proxy too).
  return new Response(null, { status: 302, headers: { Location: f, "Cache-Control": "no-store" } });
}
