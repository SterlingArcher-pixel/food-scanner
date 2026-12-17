/** JSON response that browsers and CDNs never store. Server-side caching happens in the cached helpers. */
export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
