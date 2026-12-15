// One origin, like the server: /admin goes to the Next.js admin, everything else to the API.
// usage: node proxy.js <port> <admin port> <api port>
const http = require("http");
const [PORT, ADMIN, API] = process.argv.slice(2).map(Number);
http.createServer((req, res) => {
  const port = /^\/admin([/?]|$)/.test(req.url) ? ADMIN : API;
  const p = http.request({ host: "127.0.0.1", port, path: req.url, method: req.method, headers: req.headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  p.on("error", (e) => { if (!res.headersSent) res.writeHead(502); res.end("proxy: " + e.message); });
  req.pipe(p);
}).listen(PORT, "127.0.0.1");
