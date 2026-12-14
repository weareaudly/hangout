/** The page the live site shows while `COMING_SOON` (src/content/site.ts) is on. */
export function comingSoonResponse(pathname: string, prerendered: boolean): Response {
  const headers = {
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow',
  };
  if (pathname.startsWith('/site-api/')) {
    return new Response(
      JSON.stringify({error: 'coming_soon', message: 'This site is not open yet.'}),
      {status: 503, headers: {...headers, 'content-type': 'application/json'}}
    );
  }
  // A prerendered page is written to a file at build time, so it keeps 200;
  // server-rendered pages answer 503 so search engines know to come back later.
  return new Response(HTML, {
    status: prerendered ? 200 : 503,
    headers: {...headers, 'content-type': 'text/html; charset=utf-8', 'retry-after': '86400'},
  });
}

const HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Hangout — Coming soon</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 32px;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
    background: #ffffff; color: #111827;
  }
  main { max-width: 520px; text-align: center; }
  img { width: 160px; height: auto; margin: 0 auto 40px; display: block; }
  .label {
    font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 12px; font-weight: 600;
    letter-spacing: .08em; text-transform: uppercase; color: #FF4500; margin: 0 0 16px;
  }
  h1 { font-size: clamp(36px, 7vw, 64px); font-weight: 500; line-height: 1.04; margin: 0 0 16px; }
  p { font-size: 16px; line-height: 1.6; color: #4B5563; margin: 0; }
  @media (prefers-color-scheme: dark) {
    body { background: #0f1115; color: #f3f4f6; }
    p { color: #9ca3af; }
  }
</style>
</head>
<body>
<main>
  <img src="/ho-emblem-wordmark.png" alt="Hangout" />
  <p class="label">Coming soon</p>
  <h1>Something new is on the way.</h1>
  <p>We're putting the finishing touches on the site. Check back soon.</p>
</main>
</body>
</html>`;
