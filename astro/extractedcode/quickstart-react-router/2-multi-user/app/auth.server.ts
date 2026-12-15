import * as client from "openid-client";
import { createCookieSessionStorage, redirect } from "react-router";

process.loadEnvFile();

const FUSIONAUTH_URL = "http://localhost:9011";
const CLIENT_ID = process.env.FUSIONAUTH_CLIENT_ID!;
const CLIENT_SECRET = process.env.FUSIONAUTH_CLIENT_SECRET!;
const CALLBACK_URL = process.env.FUSIONAUTH_CALLBACK_URL!;

export type User = { id: string; name: string };

type SessionData = { user: User; codeVerifier: string; state: string };

const sessionStorage = createCookieSessionStorage<SessionData>({
  cookie: {
    name: "__session",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secrets: [process.env.SESSION_SECRET!],
  },
});

function getSession(request: Request) {
  return sessionStorage.getSession(request.headers.get("Cookie"));
}

function getConfig() {
  // The local FusionAuth instance uses HTTP, which openid-client blocks by default.
  return client.discovery(new URL(FUSIONAUTH_URL), CLIENT_ID, CLIENT_SECRET, undefined, {
    execute: [client.allowInsecureRequests],
  });
}

export async function requireUser(request: Request) {
  const session = await getSession(request);
  const user = session.get("user");
  if (!user) {
    throw redirect("/login");
  }
  return user;
}

export async function startLogin(request: Request) {
  const config = await getConfig();
  const session = await getSession(request);
  const codeVerifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  session.set("codeVerifier", codeVerifier);
  session.set("state", state);

  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: CALLBACK_URL,
    scope: "openid profile",
    code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
  });
  return redirect(url.href, { headers: { "Set-Cookie": await sessionStorage.commitSession(session) } });
}

export async function finishLogin(request: Request) {
  const config = await getConfig();
  const session = await getSession(request);
  const tokens = await client.authorizationCodeGrant(config, new URL(request.url), {
    pkceCodeVerifier: session.get("codeVerifier"),
    expectedState: session.get("state"),
  });

  session.unset("codeVerifier");
  session.unset("state");
  const { sub, given_name, family_name } = tokens.claims()!;
  const name = `${given_name ?? ""} ${family_name ?? ""}`.trim() || "writer";
  session.set("user", { id: sub, name });
  return redirect("/", { headers: { "Set-Cookie": await sessionStorage.commitSession(session) } });
}

export async function logout(request: Request) {
  const session = await getSession(request);
  const url = `${FUSIONAUTH_URL}/oauth2/logout?` + new URLSearchParams({ client_id: CLIENT_ID });
  return redirect(url, { headers: { "Set-Cookie": await sessionStorage.destroySession(session) } });
}
