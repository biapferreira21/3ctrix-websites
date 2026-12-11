const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function analyticsGateway(
  request,
  action,
  { projectUrl, projectKey, transport = fetch },
) {
  if (request.method !== "POST" || new URL(request.url).search)
    return reply({ ok: false }, 405);
  const headers = { apikey: projectKey, "Content-Type": "application/json" };
  if (projectKey.split(".").length === 3)
    headers.Authorization = "Bearer " + projectKey;
  try {
    const raw = await request.text();
    if (raw.length > 30000) return reply({ ok: false }, 413);
    const body = JSON.parse(raw);
    let rpc, params;
    if (action === "collect") {
      if (
        !Array.isArray(body.rows) ||
        body.rows.length < 1 ||
        body.rows.length > 20
      )
        return reply({ ok: false }, 422);
      rpc = "trix_collect_site_analytics";
      params = { p_rows: body.rows };
    } else if (action === "prune") {
      rpc = "trix_prune_site_analytics";
      params = {};
    } else {
      if (
        ![1, 7, 30, 90].includes(body.days) ||
        typeof body.access_token !== "string" ||
        body.access_token.length > 6000
      )
        return reply({ ok: false }, 422);
      const auth = await transport(new URL("/auth/v1/user", projectUrl), {
        headers: { ...headers, Authorization: "Bearer " + body.access_token },
        signal: AbortSignal.timeout(10000),
      });
      if (!auth.ok) return reply({ ok: false }, 401);
      const user = await auth.json();
      if (!user.id || !user.email_confirmed_at)
        return reply({ ok: false }, 401);
      rpc = "trix_site_analytics_report";
      params = { p_user: user.id, p_days: body.days };
    }
    const r = await transport(new URL("/rest/v1/rpc/" + rpc, projectUrl), {
      method: "POST",
      headers,
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    if (!r.ok) return reply({ ok: false }, r.status === 403 ? 403 : 503);
    return reply(await r.json());
  } catch {
    return reply({ ok: false }, 503);
  }
}
