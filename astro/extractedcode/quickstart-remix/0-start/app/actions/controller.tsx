import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import { assets } from '../assets.ts'
import { routes } from '../routes.ts'
import { Document } from './document.tsx'

const NOTE_FILE = 'note.txt'

export default createController(routes, {
  actions: {
    async assets(context) {
      return (await assets.fetch(context.request)) ?? new Response('Not Found', { status: 404 })
    },
    home(context) {
      let note = existsSync(NOTE_FILE) ? readFileSync(NOTE_FILE, 'utf8') : ''

      return context.render(
        <Document title="Notes">
          <h1>Notes</h1>
          <form method="post" action={routes.save.href()}>
            <label htmlFor="content">Your note</label>
            <br />
            <textarea id="content" name="content" rows={8} cols={40} defaultValue={note} />
            <br />
            <button type="submit">Save Changes</button>
          </form>
        </Document>,
      )
    },
    save(context) {
      writeFileSync(NOTE_FILE, String(context.formData.get('content') ?? ''))
      return redirect(routes.home.href(), 303)
    },
  },
})
