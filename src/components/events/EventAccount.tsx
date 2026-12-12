"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { trackSiteAction } from "@/lib/site-analytics.client";
import dynamic from "next/dynamic";
const EventManagementLink = dynamic(
  () => import("./EventManager").then((m) => m.EventManagementLink),
  { ssr: false },
);
import { Bookmark, UserRound, X, LogOut } from "lucide-react";
import type { Member } from "@/lib/event-account.server";
type Mode = "login" | "signup" | "recover" | "profile" | "password";
type AccountContext = {
  user: Member | null;
  loading: boolean;
  openAccount: (mode?: Mode) => void;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};
const Account = createContext<AccountContext | null>(null);
export const useEventAccount = () => {
  const value = useContext(Account);
  if (!value) throw Error("Event account provider missing");
  return value;
};
export function EventAccountProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<Member | null>(null),
    [loading, setLoading] = useState(true),
    [open, setOpen] = useState(false),
    [mode, setMode] = useState<Mode>("login");
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/events/account", { cache: "no-store" });
      if (r.ok) setUser((await r.json()).user);
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const openAccount = useCallback((m: Mode = "login") => {
    setMode(m);
    setOpen(true);
  }, []);
  useEffect(() => {
    const show = () => openAccount(user ? "profile" : "login");
    window.addEventListener("3ctrix:sign-in", show);
    return () => window.removeEventListener("3ctrix:sign-in", show);
  }, [openAccount, user]);
  const signOut = useCallback(async () => {
    const r = await fetch("/api/events/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    if (!r.ok) throw Error("Sign-out failed. Please try again.");
    setUser(null);
    setOpen(false);
  }, []);
  return (
    <Account.Provider value={{ user, loading, openAccount, refresh, signOut }}>
      {children}
      <AccountDialog
        open={open}
        mode={mode}
        setMode={setMode}
        close={() => setOpen(false)}
        user={user}
        setUser={setUser}
        signOut={signOut}
      />
    </Account.Provider>
  );
}
function AccountDialog({
  open,
  mode,
  setMode,
  close,
  user,
  setUser,
  signOut,
}: {
  open: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
  close: () => void;
  user: Member | null;
  setUser: (user: Member | null) => void;
  signOut: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false);
  useEffect(() => {
    const d = dialog.current;
    if (open && !d?.open) {
      setMessage("");
      d?.showModal();
    } else if (!open && d?.open) d.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);
  const change = (next: Mode) => {
    setMode(next);
    setMessage("");
    setError(false);
  };
  const title = {
    login: "Welcome back.",
    signup: "Make room for good ideas.",
    recover: "Reset your password.",
    profile: "Your account.",
    password: "Choose a new password.",
  }[mode];
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const action = mode === "signup" ? "signup" : mode;
      const r = await fetch("/api/events/account", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          action,
          email: f.get("email"),
          password: f.get("password"),
          firstName: f.get("firstName"),
          lastName: f.get("lastName"),
          phone: f.get("phone"),
          country: f.get("country"),
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Please try again.");
      if (mode === "signup") trackSiteAction("signup");
      setError(false);
      setMessage(data.message || "");
      if ("user" in data) setUser(data.user);
      if (mode === "login" || mode === "profile") {
        form.reset();
        if (data.user && !data.user.profileComplete) {
          setMode("profile");
          setMessage("Add your first name and surname to continue.");
        } else close();
      } else if (mode === "password") {
        form.reset();
        setMode("login");
      } else form.reset();
    } catch (e) {
      setError(true);
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="events-app ev-account-layer">
      <dialog
        className="ev-account-dialog"
        ref={dialog}
        onCancel={close}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
        aria-labelledby="ev-account-title"
      >
        <div className="ev-account-top">
          <span>3C TRIX / YOUR WORLD</span>
          <button type="button" onClick={close} aria-label="Close account">
            <X size={20} />
          </button>
        </div>
        <h2 id="ev-account-title">{title}</h2>
        {["login", "signup"].includes(mode) && (
          <div className="ev-account-tabs">
            <button
              type="button"
              aria-pressed={mode === "login"}
              onClick={() => change("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={mode === "signup"}
              onClick={() => change("signup")}
            >
              Create account
            </button>
          </div>
        )}
        {mode === "profile" && (
          <p className="ev-account-email">{user?.email}</p>
        )}
        <form key={mode} onSubmit={submit} className="ev-account-form">
          {["signup", "profile"].includes(mode) && (
            <div className="ev-account-names">
              <label>
                First name
                <input
                  name="firstName"
                  autoComplete="given-name"
                  required
                  maxLength={80}
                  defaultValue={mode === "profile" ? user?.firstName : ""}
                />
              </label>
              <label>
                Surname
                <input
                  name="lastName"
                  autoComplete="family-name"
                  required
                  maxLength={80}
                  defaultValue={mode === "profile" ? user?.lastName : ""}
                />
              </label>
            </div>
          )}
          {["login", "signup", "recover"].includes(mode) && (
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
          )}
          {["login", "signup", "password"].includes(mode) && (
            <label>
              {mode === "password" ? "New password" : "Password"}
              <input
                name="password"
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                required
                minLength={mode === "login" ? 1 : 10}
                maxLength={72}
              />
              {mode !== "login" && <small>At least 10 characters.</small>}
            </label>
          )}
          {["signup", "profile"].includes(mode) && (
            <details className="ev-account-optional">
              <summary>Optional details</summary>
              <div className="ev-account-names">
                <label>
                  Phone <small>(optional)</small>
                  <input
                    type="tel"
                    name="phone"
                    autoComplete="tel"
                    maxLength={30}
                    defaultValue={mode === "profile" ? user?.phone : ""}
                  />
                </label>
                <label>
                  Country <small>(optional)</small>
                  <input
                    name="country"
                    autoComplete="country-name"
                    maxLength={80}
                    defaultValue={mode === "profile" ? user?.country : ""}
                  />
                </label>
              </div>
            </details>
          )}
          <button className="ev-primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : {
                  login: "Sign in",
                  signup: "Create account",
                  recover: "Send reset link",
                  profile: "Save profile",
                  password: "Update password",
                }[mode]}
          </button>
          {mode === "login" && (
            <button
              type="button"
              className="ev-account-text"
              onClick={() => change("recover")}
            >
              Forgot password?
            </button>
          )}
          {mode === "recover" && (
            <button
              type="button"
              className="ev-account-text"
              onClick={() => change("login")}
            >
              Back to sign in
            </button>
          )}
          {mode === "signup" && (
            <p className="ev-account-fine">
              By creating an account, you agree to our{" "}
              <Link href="/termos-e-condicoes">terms</Link> and{" "}
              <Link href="/politica-de-privacidade">privacy policy</Link>.
              Newsletter subscription is separate.
            </p>
          )}
          {mode === "profile" && (
            <div className="ev-account-secondary">
              <Link href="/events/plans" onClick={close}>
                <Bookmark size={15} />
                My event plan
              </Link>
              <button type="button" onClick={() => change("password")}>
                Change password
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void signOut().catch((e) => {
                    setMessage(e.message);
                    setError(true);
                  });
                }}
              >
                <LogOut size={15} />
                Sign out
              </button>
            </div>
          )}
          {message && (
            <p role={error ? "alert" : "status"} className="ev-account-message">
              {message}
            </p>
          )}
        </form>
      </dialog>
    </div>
  );
}
export function EventAccountControls() {
  const { user, loading, openAccount } = useEventAccount();
  return (
    <div className="ev-account-controls">
      <Link href="/events/plans">
        <Bookmark size={15} />
        <span>My plan</span>
      </Link>
      <button
        type="button"
        disabled={loading}
        onClick={() => openAccount(user ? "profile" : "login")}
      >
        <UserRound size={15} />
        {user ? user.firstName || "Account" : "Sign in"}
      </button>
    </div>
  );
}
export function EventAccountPage() {
  const { user, loading, openAccount, signOut } = useEventAccount();
  const [recovery, setRecovery] = useState(false),
    [requestedSignIn, setRequestedSignIn] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    setRecovery(p.get("recovery") === "1");
    setRequestedSignIn(p.get("signin") === "1");
    if (p.get("confirmed") === "1")
      setMessage("Email confirmed. You are signed in.");
    if (p.size) history.replaceState(null, "", "/events/account");
  }, []);
  useEffect(() => {
    if (requestedSignIn && !loading) {
      setRequestedSignIn(false);
      openAccount(user ? "profile" : "login");
    }
  }, [requestedSignIn, loading, user, openAccount]);
  useEffect(() => {
    if (recovery && user) {
      openAccount("password");
      setRecovery(false);
    }
  }, [recovery, user, openAccount]);
  return (
    <section className="ev-member-page">
      <span className="ev-community-kicker">YOUR WORLD, CONNECTED</span>
      <h1>
        {user
          ? "Hello, " + (user.firstName || "there") + "."
          : "Your next plan starts here."}
      </h1>
      {message && <p role="status">{message}</p>}
      {loading ? (
        <p>Opening your account…</p>
      ) : user ? (
        <>
          <p>{user.email}</p>
          <div className="ev-member-actions">
            <EventManagementLink />
            <Link className="ev-primary" href="/events/plans">
              Open my plan
            </Link>
            <button type="button" onClick={() => openAccount("profile")}>
              Edit profile
            </button>
            <button
              type="button"
              onClick={() => void signOut().catch((e) => setMessage(e.message))}
            >
              Sign out
            </button>
          </div>
          <Link href="/events">Explore events →</Link>
        </>
      ) : (
        <>
          <p>
            Save your plans, share them with friends and rate events you have
            experienced.
          </p>
          <div className="ev-member-actions">
            <button
              className="ev-primary"
              onClick={() => openAccount("signup")}
            >
              Create account
            </button>
            <button onClick={() => openAccount("login")}>Sign in</button>
          </div>
        </>
      )}
    </section>
  );
}
