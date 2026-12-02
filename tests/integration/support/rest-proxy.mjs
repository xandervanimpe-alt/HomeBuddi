// Supabase clients call <url>/rest/v1/... PostgREST serves at the root, so this proxy strips the prefix.
// Local testing only.
import http from 'node:http';

const target = new URL(process.env.POSTGREST_URL ?? 'http://127.0.0.1:3000');
const port = Number(process.env.PROXY_PORT ?? 54321);
const prefix = '/rest/v1';

http
  .createServer((req, res) => {
    if (!req.url?.startsWith(prefix)) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
      return;
    }
    const path = req.url.slice(prefix.length) || '/';
    const upstream = http.request(
      { host: target.hostname, port: target.port, path, method: req.method, headers: req.headers },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    upstream.on('error', (error) => {
      res.writeHead(502, { 'content-type': 'text/plain' });
      res.end(`upstream error: ${error.message}`);
    });
    req.pipe(upstream);
  })
  .listen(port, () => {
    console.log(`rest proxy on :${port} -> ${target.origin}`);
  });
