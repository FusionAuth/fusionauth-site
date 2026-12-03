import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("oauth-callback", "routes/oauth-callback.ts"),
  route("logout", "routes/logout.ts"),
] satisfies RouteConfig;
