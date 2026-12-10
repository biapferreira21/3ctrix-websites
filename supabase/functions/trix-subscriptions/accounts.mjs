const headers = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const result = (data, status = 200) => Response.json(data, { status, headers });
// Called only after the parent gateway authenticates the private Worker key.
export async function accountGateway(
  request,
  action,
  { projectUrl, projectKey, transport = fetch },
) {
  if (request.method !== "POST") return result({ error: "method" }, 405);
  const text = await request.text();
  if (text.length > 10000) return result({ error: "too_large" }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return result({ error: "invalid" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return result({ error: "invalid" }, 400);
  const admin = { apikey: projectKey, "Content-Type": "application/json" };
  if (projectKey.split(".").length === 3)
    admin.Authorization = "Bearer " + projectKey;
  async function call(path, method = "POST", data, access) {
    const h = {
      ...admin,
      ...(access ? { Authorization: "Bearer " + access } : {}),
    };
    const r = await transport(new URL("/auth/v1/" + path, projectUrl), {
      method,
      headers: h,
      body: data === undefined ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    const json = r.status === 204 ? {} : await r.json();
    if (!r.ok) {
      const e = new Error("auth-unavailable");
      e.status = r.status;
      e.code = json.error_code || json.code || "auth_error";
      throw e;
    }
    return json;
  }
  async function profile(user) {
    const u = new URL("/rest/v1/trix_member_profiles", projectUrl);
    u.searchParams.set("id", "eq." + user.id);
    u.searchParams.set("limit", "1");
    const r = await transport(u, {
      headers: admin,
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!r.ok) throw Error("profile-unavailable");
    const row = (await r.json())[0] || null;
    if (row && row.email !== user.email) {
      const syncURL = new URL(u);
      syncURL.searchParams.delete("limit");
      const sync = await transport(syncURL, {
        method: "PATCH",
        headers: { ...admin, Prefer: "return=minimal" },
        body: JSON.stringify({ email: user.email }),
        signal: AbortSignal.timeout(10000),
      });
      if (!sync.ok) throw Error("profile-unavailable");
    }
    return row;
  }
  async function saveProfile(user, fields, ignore = false) {
    const url = new URL(
      "/rest/v1/trix_member_profiles?on_conflict=id",
      projectUrl,
    );
    const r = await transport(url, {
      method: "POST",
      headers: {
        ...admin,
        Prefer:
          "resolution=" +
          (ignore ? "ignore" : "merge") +
          "-duplicates,return=representation",
      },
      body: JSON.stringify({
        id: user.id,
        email: user.email,
        first_name: fields.firstName,
        last_name: fields.lastName,
        phone: fields.phone || null,
        country: fields.country || null,
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw Error("profile-unavailable");
    return (await r.json())[0] || (await profile(user));
  }
  async function current(access) {
    const user = await call("user", "GET", undefined, access);
    if (!user.id || !user.email_confirmed_at) {
      const e = Error("unconfirmed");
      e.status = 401;
      e.code = "email_not_confirmed";
      throw e;
    }
    return user;
  }
  const session = async (data) => {
    if (!data.user?.email_confirmed_at) {
      const e = Error("unconfirmed");
      e.status = 401;
      e.code = "email_not_confirmed";
      throw e;
    }
    return {
      session: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_in: data.expires_in,
      },
      user: { id: data.user.id, email: data.user.email },
      profile: await profile(data.user),
    };
  };
  try {
    if (action === "register") {
      const p = new URL("/rest/v1/trix_member_profiles", projectUrl);
      p.searchParams.set("email", "eq." + body.email);
      p.searchParams.set("limit", "1");
      const previousResponse = await transport(p, {
        headers: admin,
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      if (!previousResponse.ok) throw Error("profile-unavailable");
      const previous = (await previousResponse.json())[0];
      if (previous) {
        const existing = await call("admin/users/" + previous.id, "GET");
        if (existing.email_confirmed_at)
          return result({ alreadyRegistered: true });
        const link = await call("admin/generate_link", "POST", {
          type: "magiclink",
          email: body.email,
        });
        return result({ token_hash: link.hashed_token, type: "email" });
      }
      let link;
      try {
        link = await call("admin/generate_link", "POST", {
          type: "signup",
          email: body.email,
          password: body.password,
          data: { first_name: body.firstName, last_name: body.lastName },
        });
      } catch (e) {
        if (["email_exists", "user_already_exists"].includes(e.code))
          return result({ alreadyRegistered: true });
        throw e;
      }
      await saveProfile(link, body, true);
      return result({ token_hash: link.hashed_token, type: "signup" });
    }
    if (action === "login")
      return result(
        await session(
          await call("token?grant_type=password", "POST", {
            email: body.email,
            password: body.password,
          }),
        ),
      );
    if (action === "refresh")
      return result(
        await session(
          await call("token?grant_type=refresh_token", "POST", {
            refresh_token: body.refresh_token,
          }),
        ),
      );
    if (action === "user") {
      const user = await current(body.access_token);
      return result({
        user: { id: user.id, email: user.email },
        profile: await profile(user),
      });
    }
    if (action === "logout") {
      try {
        await call("logout", "POST", {}, body.access_token);
      } catch {}
      return result({ ok: true });
    }
    if (action === "verify") {
      if (
        !["signup", "email", "recovery"].includes(body.type) ||
        !/^[a-zA-Z0-9_-]{20,256}$/.test(body.token_hash || "")
      )
        return result({ error: "invalid" }, 400);
      const data = await call("verify", "POST", {
        token_hash: body.token_hash,
        type: body.type,
      });
      return result(await session(data));
    }
    if (action === "recover") {
      try {
        const link = await call("admin/generate_link", "POST", {
          type: "recovery",
          email: body.email,
        });
        return result({ token_hash: link.hashed_token, type: "recovery" });
      } catch (e) {
        if (e.status < 500) return result({ unavailable: true });
        throw e;
      }
    }
    if (action === "profile") {
      const user = await current(body.access_token);
      return result({
        user: { id: user.id, email: user.email },
        profile: await saveProfile(user, body),
      });
    }
    if (action === "password") {
      await current(body.access_token);
      await call("user", "PUT", { password: body.password }, body.access_token);
      return result({ ok: true });
    }
    return result({ error: "unknown" }, 404);
  } catch (e) {
    const code = [
      "invalid_credentials",
      "email_not_confirmed",
      "email_exists",
      "user_already_exists",
      "weak_password",
      "over_request_rate_limit",
    ].includes(e.code)
      ? e.code
      : "auth_error";
    return result(
      { error: code },
      e.status >= 400 && e.status < 500 ? e.status : 503,
    );
  }
}
