import { Form } from "react-router";
import type { Route } from "./+types/login";
import { startLogin } from "../auth.server";

export function meta() {
  return [{ title: "Log in" }];
}

export function action({ request }: Route.ActionArgs) {
  return startLogin(request);
}

export default function Login() {
  return (
    <main className="p-4">
      <h1 className="text-2xl">Log in to Notes</h1>
      <Form method="post" reloadDocument>
        <button type="submit" className="border px-3 py-1">Log in with FusionAuth</button>
      </Form>
    </main>
  );
}
