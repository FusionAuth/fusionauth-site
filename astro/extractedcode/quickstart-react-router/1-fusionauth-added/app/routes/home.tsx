import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Form } from "react-router";
import type { Route } from "./+types/home";
import { requireUserId } from "../auth.server";

const NOTE_FILE = "note.txt";

export function meta() {
  return [{ title: "Notes" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  await requireUserId(request);
  return { note: existsSync(NOTE_FILE) ? readFileSync(NOTE_FILE, "utf8") : "" };
}

export async function action({ request }: Route.ActionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  writeFileSync(NOTE_FILE, String(formData.get("content") ?? ""));
  return null;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <main className="p-4">
      <h1 className="text-2xl">Notes</h1>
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
