import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { completeAuth, finishExternalAuth, startExternalAuth } from 'remix/auth'
import { requireAuth } from 'remix/middleware/auth'
import { getCsrfToken } from 'remix/middleware/csrf'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import { assets } from '../assets.ts'
import { CLIENT_ID, FUSIONAUTH_URL, fusionAuth, type User } from '../auth.ts'
import { routes } from '../routes.ts'
import { Document } from './document.tsx'

const DATA_DIR = 'user_data'

function noteFile(user: User) {
  return `${DATA_DIR}/note-${user.id}.txt`
}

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
        let user = context.auth.identity
        let file = noteFile(user)
        let note = existsSync(file) ? readFileSync(file, 'utf8') : `Write a note, ${user.name}.`
        let csrfToken = getCsrfToken(context)

        return context.render(
          <Document title="Notes">
            <h1>Welcome, {user.name}</h1>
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
        mkdirSync(DATA_DIR, { recursive: true })
        writeFileSync(noteFile(context.auth.identity), String(context.formData.get('content') ?? ''))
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
      let { sub, given_name, family_name } = result.profile
      let name = `${given_name ?? ''} ${family_name ?? ''}`.trim() || 'writer'
      completeAuth(context).set('user', { id: sub, name })
      return redirect(routes.home.href())
    },
    logout(context) {
      context.session.destroy()
      return redirect(`${FUSIONAUTH_URL}/oauth2/logout?` + new URLSearchParams({ client_id: CLIENT_ID }), 303)
    },
  },
})
