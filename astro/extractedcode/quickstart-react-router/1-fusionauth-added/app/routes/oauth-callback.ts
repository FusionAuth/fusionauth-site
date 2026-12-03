import type { Route } from "./+types/oauth-callback";
import { finishLogin } from "../auth.server";

export function loader({ request }: Route.LoaderArgs) {
  return finishLogin(request);
}
