import test from "node:test";
import assert from "node:assert/strict";
import { accountGateway } from "../supabase/functions/trix-subscriptions/accounts.mjs";

function fixture(existing = []) {
  const users = new Map(existing.map((u) => [u.email, structuredClone(u)]));
  const profiles = new Map();
  let generated = 0;
  const transport = async (target, options = {}) => {
    const u = new URL(target),
      b = options.body ? JSON.parse(options.body) : {};
    if (u.pathname === "/auth/v1/admin/users")
      return Response.json({
        users: [...users.values()].filter((user) =>
          user.email.includes(u.searchParams.get("filter")),
        ),
      });
    if (u.pathname === "/auth/v1/admin/generate_link") {
      let user = users.get(b.email);
      if (!user) {
        user = {
          id: crypto.randomUUID(),
          email: b.email,
          email_confirmed_at: null,
          user_metadata: b.data,
          password: b.password,
        };
        users.set(b.email, user);
      }
      generated++;
      return Response.json({
        ...user,
        hashed_token: "one-time-link-" + generated,
      });
    }
    if (u.pathname === "/auth/v1/token") {
      const user = users.get(b.email);
      if (!user?.email_confirmed_at)
        return Response.json(
          { error_code: "email_not_confirmed" },
          { status: 400 },
        );
      return Response.json({
        user,
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
      });
    }
    if (u.pathname === "/auth/v1/verify") {
      const user = [...users.values()][0];
      user.email_confirmed_at = "2026-12-10T12:00:00Z";
      return Response.json({
        user,
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
      });
    }
    if (u.pathname === "/auth/v1/user")
      return Response.json([...users.values()][0]);
    if (u.pathname === "/rest/v1/trix_member_profiles") {
      if (options.method === "POST") {
        const user = [...users.values()].find((user) => user.id === b.id);
        assert.ok(
          user?.email_confirmed_at,
          "Never insert an unconfirmed profile",
        );
        if (!profiles.has(b.id)) profiles.set(b.id, b);
        return Response.json([profiles.get(b.id)]);
      }
      return Response.json(
        profiles.has(u.searchParams.get("id").slice(3))
          ? [profiles.get(u.searchParams.get("id").slice(3))]
          : [],
      );
    }
    throw Error("Unexpected upstream path: " + u.pathname);
  };
  const request = (action, body) =>
    accountGateway(
      new Request("https://private.gateway/auth/" + action, {
        method: "POST",
        body: JSON.stringify(body),
      }),
      action,
      {
        projectUrl: "https://test.supabase.co",
        projectKey: "sb_secret_test_only",
        transport,
      },
    );
  return {
    users,
    profiles,
    request,
    get generated() {
      return generated;
    },
  };
}
const signup = {
  email: "no-inbox@example.invalid",
  password: "Never sent to an inbox",
  firstName: "Example",
  lastName: "Member",
  phone: "+351 910 000 000",
  country: "Portugal",
};

test("pending email never creates a member profile or authenticates; confirmation creates the profile with optional details", async () => {
  const f = fixture();
  assert.equal((await f.request("register", signup)).status, 200);
  assert.equal(f.users.size, 1);
  assert.equal(f.profiles.size, 0);
  assert.equal((await f.request("login", signup)).status, 400);
  assert.equal(f.profiles.size, 0);
  const verified = await f.request("verify", {
    token_hash: "a".repeat(64),
    type: "signup",
  });
  assert.equal(verified.status, 200);
  const result = await verified.json();
  assert.equal(f.profiles.size, 1);
  assert.equal(result.profile.first_name, signup.firstName);
  assert.equal(result.profile.last_name, signup.lastName);
  assert.equal(result.profile.phone, signup.phone);
  assert.equal(result.profile.country, signup.country);
});

test("a pending registration can resend confirmation without creating a profile or overwriting its original password", async () => {
  const f = fixture();
  await f.request("register", signup);
  const second = await f.request("register", {
    ...signup,
    password: "A different password",
    firstName: "Changed",
  });
  assert.equal(second.status, 200);
  assert.equal((await second.json()).type, "email");
  assert.equal(f.generated, 2);
  assert.equal(f.profiles.size, 0);
  assert.equal(f.users.get(signup.email).password, signup.password);
  assert.equal(
    f.users.get(signup.email).user_metadata.first_name,
    signup.firstName,
  );
});

test("re-registering an existing confirmed user does not generate another link or modify their profile", async () => {
  const f = fixture([
    {
      id: crypto.randomUUID(),
      email: signup.email,
      email_confirmed_at: "2026-12-10T12:00:00Z",
    },
  ]);
  const response = await f.request("register", signup);
  assert.deepEqual(await response.json(), { alreadyRegistered: true });
  assert.equal(f.generated, 0);
  assert.equal(f.profiles.size, 0);
});

test("verified Auth lookup still rejects an unconfirmed identity and never creates its profile", async () => {
  const f = fixture();
  await f.request("register", signup);
  const response = await f.request("user", {
    access_token: "untrusted-session",
  });
  assert.equal(response.status, 401);
  assert.equal(f.profiles.size, 0);
});
