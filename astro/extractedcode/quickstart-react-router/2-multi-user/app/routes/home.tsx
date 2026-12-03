import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Form } from "react-router";
import type { Route } from "./+types/home";
import { requireUser, type User } from "../auth.server";

const DATA_DIR = "user_data";

function noteFile(user: User) {
  return `${DATA_DIR}/note-${user.id}.txt`;
}

export function meta() {
  return [{ title: "Notes" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);
  const file = noteFile(user);
  const note = existsSync(file) ? readFileSync(file, "utf8") : `Write a note, ${user.name}.`;
  return { name: user.name, note };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireUser(request);
  const formData = await request.formData();
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(noteFile(user), String(formData.get("content") ?? ""));
  return null;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <main className="p-4">
      <h1 className="text-2xl">Welcome, {loaderData.name}</h1>
      <Form method="post">
        <label htmlFor="content">Your note</label>
        <br />
        <textarea id="content" name="content" rows={8} cols={40} defaultValue={loaderData.note} className="border p-2" />
        <br />
        <button type="submit" className="border px-3 py-1">Save Changes</button>
      </Form>
      <Form method="post" action="/logout" reloadDocument>
        <button type="submit" className="border px-3 py-1">Logout</button>
      </Form>
    </main>
  );
}
