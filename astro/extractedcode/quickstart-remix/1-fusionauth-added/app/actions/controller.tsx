import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { completeAuth, finishExternalAuth, startExternalAuth } from 'remix/auth'
import { requireAuth } from 'remix/middleware/auth'
import { getCsrfToken } from 'remix/middleware/csrf'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import { assets } from '../assets.ts'
import { CLIENT_ID, FUSIONAUTH_URL, fusionAuth, type User } from '../auth.ts'
import { routes } from '../routes.ts'
import { Document } from './document.tsx'

const NOTE_FILE = 'note.txt'

const requireLogin = requireAuth<User>({
  onFailure: () => redirect(routes.login.href()),
})

export default createController(routes, {
  actions: {
    async assets(context) {
      return (await assets.fetch(context.request)) ?? new Response('Not Found', { status: 404 })
    },
    home: {
      middleware: [requireLogin],
      handler(context) {
        let note = existsSync(NOTE_FILE) ? readFileSync(NOTE_FILE, 'utf8') : ''
        let csrfToken = getCsrfToken(context)

        return context.render(
          <Document title="Notes">
            <h1>Notes</h1>
            <form method="post" action={routes.save.href()}>
              <input type="hidden" name="_csrf" value={csrfToken} />
              <label htmlFor="content">Your note</label>
              <br />
              <textarea id="content" name="content" rows={8} cols={40} defaultValue={note} />
              <br />
              <button type="submit">Save Changes</button>
            </form>
            <form method="post" action={routes.logout.href()} data-rmx-document>
              <input type="hidden" name="_csrf" value={csrfToken} />
              <button type="submit">Logout</button>
            </form>
          </Document>,
        )
      },
    },
    save: {
      middleware: [requireLogin],
      handler(context) {
        writeFileSync(NOTE_FILE, String(context.formData.get('content') ?? ''))
        return redirect(routes.home.href(), 303)
      },
    },
    login(context) {
      return context.render(
        <Document title="Log in">
          <h1>Log in to Notes</h1>
          <a href={routes.loginStart.href()} data-rmx-document>Log in with FusionAuth</a>
        </Document>,
      )
    },
    loginStart(context) {
      return startExternalAuth(fusionAuth, context)
    },
    async callback(context) {
      let { result } = await finishExternalAuth(fusionAuth, context)
      completeAuth(context).set('user', { id: result.profile.sub })
      return redirect(routes.home.href())
    },
    logout(context) {
      context.session.destroy()
      return redirect(`${FUSIONAUTH_URL}/oauth2/logout?` + new URLSearchParams({ client_id: CLIENT_ID }), 303)
    },
  },
})
