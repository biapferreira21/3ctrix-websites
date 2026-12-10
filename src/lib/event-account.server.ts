import {
  platformDB,
  platformReply,
  PlatformError,
  readPlatformBody,
  requestLimit,
  sameOrigin,
  type PlatformEnv,
} from "./event-platform.server.ts";
export type Member = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  country: string;
  profileComplete: boolean;
};
type AuthData = {
  user: { id: string; email: string };
  profile?: {
    first_name: string;
    last_name: string;
    phone?: string;
    country?: string;
  } | null;
  session?: { access_token: string; refresh_token: string; expires_in: number };
};
export type MemberSession = {
  user: Member | null;
  access: string | null;
  headers: Headers;
};
const cookieName = (r: Request, key: string) =>
  (new URL(r.url).protocol === "https:" ? "__Host-" : "") + "trix-" + key;
const cookieValue = (r: Request, key: string) => {
  const v =
    r.headers
      .get("Cookie")
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookieName(r, key) + "="))
      ?.split("=")
      .slice(1)
      .join("=") || "";
  return /^[a-zA-Z0-9._~-]{1,6000}$/.test(v) ? v : "";
};
function putCookie(
  h: Headers,
  r: Request,
  key: string,
  value: string,
  max: number,
) {
  h.append(
    "Set-Cookie",
    `${cookieName(r, key)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${max}${new URL(r.url).protocol === "https:" ? "; Secure" : ""}`,
  );
}
function clearCookies(h: Headers, r: Request) {
  putCookie(h, r, "access", "", 0);
  putCookie(h, r, "refresh", "", 0);
  putCookie(h, r, "rater", "", 0);
}
const member = (data: AuthData): Member => ({
  id: data.user.id,
  email: data.user.email,
  firstName: data.profile?.first_name || "",
  lastName: data.profile?.last_name || "",
  phone: data.profile?.phone || "",
  country: data.profile?.country || "",
  profileComplete: !!data.profile?.first_name && !!data.profile?.last_name,
});
function acceptSession(data: AuthData, h: Headers, r: Request) {
  if (
    !data.session?.access_token ||
    !data.session.refresh_token ||
    data.session.access_token.length > 3800
  )
    throw new PlatformError(503, "unavailable");
  putCookie(
    h,
    r,
    "access",
    data.session.access_token,
    Math.max(30, Math.min(3600, data.session.expires_in || 3600)),
  );
  putCookie(h, r, "refresh", data.session.refresh_token, 30 * 86400);
  putCookie(h, r, "rater", "", 0);
  return { user: member(data), access: data.session.access_token, headers: h };
}
export async function accountSession(
  request: Request,
  env: PlatformEnv,
): Promise<MemberSession> {
  const h = new Headers(),
    access = cookieValue(request, "access"),
    refresh = cookieValue(request, "refresh");
  if (access)
    try {
      const data = (await platformDB(
        env,
        "auth/user",
        "POST",
        {},
        { access_token: access },
      )) as AuthData;
      return { user: member(data), access, headers: h };
    } catch (e) {
      if (!(e instanceof PlatformError) || e.status >= 500) throw e;
    }
  if (refresh)
    try {
      return acceptSession(
        (await platformDB(
          env,
          "auth/refresh",
          "POST",
          {},
          { refresh_token: refresh },
        )) as AuthData,
        h,
        request,
      );
    } catch (e) {
      if (!(e instanceof PlatformError) || e.status >= 500) throw e;
    }
  if (access || refresh) clearCookies(h, request);
  return { user: null, access: null, headers: h };
}
function field(value: unknown, label: string, max: number, required = false) {
  const text = typeof value === "string" ? value.trim() : "";
  if (
    (required && !text) ||
    text.length > max ||
    /[\u0000-\u001f\u007f]/.test(text)
  )
    throw new PlatformError(422, `Please enter a valid ${label}.`);
  return text;
}
function profileFields(data: Record<string, unknown>) {
  const firstName = field(data.firstName, "first name", 80, true),
    lastName = field(data.lastName, "surname", 80, true),
    phone = field(data.phone, "phone number", 30),
    country = field(data.country, "country", 80);
  if (phone && !/^\+?[\d\s()-]{6,30}$/.test(phone))
    throw new PlatformError(422, "Please check your phone number.");
  return { firstName, lastName, phone, country };
}
function emailField(value: unknown) {
  const email = field(value, "email address", 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new PlatformError(422, "Please enter a valid email address.");
  return email;
}
function passwordField(value: unknown, signup = true) {
  if (
    typeof value !== "string" ||
    value.length < (signup ? 10 : 1) ||
    new TextEncoder().encode(value).length > 72
  )
    throw new PlatformError(
      422,
      signup
        ? "Use a password of at least 10 characters. Very long passwords may need to be shortened."
        : "Please check your password.",
    );
  return value;
}
async function sendAccountEmail(
  env: PlatformEnv,
  email: string,
  token: string,
  type: string,
) {
  if (!env.RESEND_API_KEY) throw new PlatformError(503, "unavailable");
  const url = new URL("https://3ctrix.com/api/events/account/confirm");
  url.searchParams.set("token_hash", token);
  url.searchParams.set("type", type);
  const recovery = type === "recovery";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": "account:" + type + ":" + token,
    },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL || "3C Trix Events <contact@3ctrix.com>",
      to: [email],
      subject: recovery
        ? "Reset your 3C Trix password"
        : "Confirm your 3C Trix account",
      text:
        (recovery
          ? "You requested a password reset for your 3C Trix account."
          : "Confirm your email address to use your 3C Trix account, rate events and save your plans.") +
        "\n\n" +
        url.href +
        "\n\nIf you did not request this, you can ignore this email.",
    }),
  });
  if (!r.ok)
    throw new PlatformError(
      503,
      "Your email could not be sent. Please try again.",
    );
}
export async function accountRequest(request: Request, env: PlatformEnv) {
  try {
    if (request.method === "GET") {
      const session = await accountSession(request, env);
      return platformReply({ user: session.user }, 200, session.headers);
    }
    if (request.method !== "POST")
      return platformReply({ error: "Method not allowed." }, 405);
    if (!sameOrigin(request))
      return platformReply(
        { error: "Please use the 3C Trix account form." },
        403,
      );
    const data = await readPlatformBody(request),
      action = data.action;
    if (action === "signup") {
      const fields = profileFields(data),
        email = emailField(data.email),
        password = passwordField(data.password);
      if (!env.RESEND_API_KEY) throw new PlatformError(503, "unavailable");
      await requestLimit(request, env, "account-signup", 30);
      const result = await platformDB(
        env,
        "auth/register",
        "POST",
        {},
        { ...fields, email, password },
      );
      if (result.token_hash)
        await sendAccountEmail(env, email, result.token_hash, result.type);
      return platformReply({
        message:
          "Check your email to confirm your account. If you already have an account, sign in.",
      });
    }
    if (action === "login") {
      const email = emailField(data.email),
        password = passwordField(data.password, false);
      await requestLimit(request, env, "account-login", 80);
      const h = new Headers(),
        session = acceptSession(
          (await platformDB(
            env,
            "auth/login",
            "POST",
            {},
            { email, password },
          )) as AuthData,
          h,
          request,
        );
      return platformReply({ user: session.user }, 200, h);
    }
    if (action === "recover") {
      const email = emailField(data.email);
      if (!env.RESEND_API_KEY) throw new PlatformError(503, "unavailable");
      await requestLimit(request, env, "account-recover", 15);
      const link = await platformDB(env, "auth/recover", "POST", {}, { email });
      if (link.token_hash)
        await sendAccountEmail(env, email, link.token_hash, "recovery");
      return platformReply({
        message: "If an account exists, a password reset link is on its way.",
      });
    }
    if (action === "logout") {
      const h = new Headers(),
        access = cookieValue(request, "access");
      if (access)
        try {
          await platformDB(
            env,
            "auth/logout",
            "POST",
            {},
            { access_token: access },
          );
        } catch {}
      clearCookies(h, request);
      return platformReply({ user: null }, 200, h);
    }
    const session = await accountSession(request, env);
    if (!session.user || !session.access)
      return platformReply(
        { error: "Sign in to continue." },
        401,
        session.headers,
      );
    if (action === "profile") {
      const fields = profileFields(data),
        result = (await platformDB(
          env,
          "auth/profile",
          "POST",
          {},
          { ...fields, access_token: session.access },
        )) as AuthData;
      return platformReply(
        { user: member(result), message: "Profile saved." },
        200,
        session.headers,
      );
    }
    if (action === "password") {
      const password = passwordField(data.password);
      await platformDB(
        env,
        "auth/password",
        "POST",
        {},
        { password, access_token: session.access },
      );
      await platformDB(
        env,
        "auth/logout",
        "POST",
        {},
        { access_token: session.access },
      );
      clearCookies(session.headers, request);
      return platformReply(
        {
          user: null,
          message: "Password updated. Sign in with your new password.",
        },
        200,
        session.headers,
      );
    }
    return platformReply({ error: "Unknown account action." }, 422);
  } catch (e) {
    const error = e instanceof PlatformError ? e : null;
    const messages: Record<string, string> = {
      invalid_credentials: "Email or password is incorrect.",
      email_not_confirmed:
        "Confirm your email before signing in. You can resend it by submitting the sign-up form again.",
      weak_password: "Please choose a stronger password.",
      auth_error:
        "This account request could not be completed. Please try again.",
    };
    return platformReply(
      {
        error:
          messages[error?.code || ""] ||
          (error && error.code !== "unavailable"
            ? error.code
            : "Accounts are temporarily unavailable. Please try again."),
      },
      error?.status || 503,
    );
  }
}
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
function accountHTML(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)} | 3C Trix</title><style>body{background:#f7f6f0;color:#123626;font:16px/1.7 system-ui;max-width:620px;margin:8vh auto;padding:24px}header{font-weight:700;border-bottom:1px solid #d5dacd;padding-bottom:18px}h1{font-size:32px;line-height:1.2}button{background:#1e543a;color:white;font:inherit;border:0;border-radius:24px;padding:12px 22px;cursor:pointer}a{color:inherit}</style></head><body><header>3C Trix / Events</header><main><h1>${escape(title)}</h1>${body}</main><p><a href="/events/account">Go to your account</a></p></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html;charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "same-origin",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  );
}
export async function accountConfirmation(request: Request, env: PlatformEnv) {
  const url = new URL(request.url);
  let token = url.searchParams.get("token_hash") || "",
    type = url.searchParams.get("type") || "";
  if (request.method === "POST") {
    if (!sameOrigin(request))
      return accountHTML(
        "Request unavailable",
        "<p>Reopen the link in your email and try again.</p>",
        403,
      );
    const text = await request.text();
    if (text.length > 1000)
      return accountHTML(
        "Link unavailable",
        "<p>Please request a new link.</p>",
        400,
      );
    const f = new URLSearchParams(text);
    token = f.get("token_hash") || token;
    type = f.get("type") || type;
  }
  if (
    !["signup", "email", "recovery"].includes(type) ||
    !/^[a-zA-Z0-9_-]{20,256}$/.test(token)
  )
    return accountHTML(
      "Link unavailable",
      "<p>This link is invalid. Sign in or request a new email.</p>",
      400,
    );
  if (request.method === "GET")
    return accountHTML(
      type === "recovery" ? "Reset your password" : "Confirm your email",
      `<p>${type === "recovery" ? "Continue to choose a new password." : "Confirm your email to start rating events and planning with friends."}</p><form method="post" action="/api/events/account/confirm"><input type="hidden" name="token_hash" value="${escape(token)}"><input type="hidden" name="type" value="${type}"><button>${type === "recovery" ? "Continue" : "Confirm email"}</button></form>`,
    );
  if (request.method !== "POST")
    return accountHTML("Request unavailable", "", 405);
  try {
    const h = new Headers();
    acceptSession(
      (await platformDB(
        env,
        "auth/verify",
        "POST",
        {},
        { token_hash: token, type },
      )) as AuthData,
      h,
      request,
    );
    h.set(
      "Location",
      "/events/account?" + (type === "recovery" ? "recovery=1" : "confirmed=1"),
    );
    h.set("Cache-Control", "no-store");
    return new Response(null, { status: 303, headers: h });
  } catch {
    return accountHTML(
      "Link unavailable",
      "<p>This link has expired or has already been used. Sign in or request a new email.</p>",
      410,
    );
  }
}
