export default {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url);

    if (incomingUrl.pathname === '/api' || incomingUrl.pathname.startsWith('/api/')) {
      const apiOrigin = String(env.API_ORIGIN || '').replace(/\/+$/, '');
      if (!apiOrigin || apiOrigin.includes('YOUR-RENDER-SERVICE')) {
        return Response.json(
          { message: 'The API backend has not been configured yet. Set API_ORIGIN after deploying the backend.' },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      let upstreamUrl;
      try {
        upstreamUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, `${apiOrigin}/`);
      } catch {
        return Response.json(
          { message: 'The API backend URL is invalid. Check the API_ORIGIN Worker variable.' },
          { status: 500, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      try {
        // Forward method, headers, cookies, query string, and streaming request body.
        // The browser still talks to this Worker origin, so the app's HttpOnly
        // SameSite=Lax session cookie remains first-party in the browser.
        const upstreamRequest = new Request(upstreamUrl.toString(), request);
        const upstreamResponse = await fetch(upstreamRequest);
        const headers = new Headers(upstreamResponse.headers);
        headers.set('Cache-Control', 'no-store');
        headers.delete('content-length');

        return new Response(upstreamResponse.body, {
          status: upstreamResponse.status,
          statusText: upstreamResponse.statusText,
          headers,
        });
      } catch (error) {
        console.error('API proxy request failed:', error?.message || error);
        return Response.json(
          { message: 'The API backend is temporarily unavailable. Check the backend deployment and logs.' },
          { status: 502, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
