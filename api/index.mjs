import { reqHandler } from '../dist/physiosmateweb/server/server.mjs';

/**
 * Restores the original client path when Vercel rewrites non-static routes
 * to `/api/index?__ssrPath=/...` while preserving all original query params.
 */
function restoreOriginalUrl(req) {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const ssrPath = parsed.searchParams.get('__ssrPath');

  if (ssrPath === null) {
    return;
  }

  parsed.searchParams.delete('__ssrPath');
  const cleanPath = '/' + ssrPath.replace(/^\/+/, '');
  const query = parsed.searchParams.toString();
  const restored = query ? `${cleanPath}?${query}` : cleanPath;

  req.url = restored;
  req.originalUrl = restored;
}

/**
 * Vercel Node.js Serverless Function entry point delegating to Angular SSR `reqHandler`.
 */
export default function handler(req, res) {
  restoreOriginalUrl(req);

  return new Promise((resolve, reject) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    res.once('finish', done);
    res.once('close', done);
    res.once('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    reqHandler(req, res);
  });
}
