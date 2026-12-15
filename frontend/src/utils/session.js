/* Per-tab session storage.

   BUG THIS FIXES: localStorage is shared by every tab of a browser profile.
   The API interceptor read the token from localStorage on every request while
   the sidebar rendered the user cached in React state — so logging out and
   logging in as a second account in one tab silently replaced the token every
   OTHER tab was sending. The other tab kept showing "admin" but the API
   answered 403 "Insufficient permissions" (and a reload flipped its identity
   outright). Only one role per browser was possible.

   MODEL NOW:
   - Every tab pins its own copy of the session in sessionStorage on first
     use, so an Administrator tab and an Investigator tab run side by side in
     the SAME browser, each with its own role, navigation and data.
   - localStorage keeps the most recent login as the browser default for NEW
     tabs and for session restore after the browser is closed.
   - Logout ends THIS tab's session and drops the browser default when it
     belongs to this tab; other tabs keep their pinned sessions (sign out in
     each tab, or close them, to end everything). A signed-out guard stops a
     logged-out tab from silently adopting another account's default.
   - A 401 (expired/invalid token) ends only the affected tab's session; the
     server is still the authority on every request.

   All storage access is try/caught: sessionStorage/localStorage can throw in
   private-browsing modes, and the app must keep working (degrading to the
   shared-store behaviour) when they do. */

const SIGNED_OUT = 'signed-out' // per-tab guard: this tab must not auto-adopt

const safe = {
  get(store, key) {
    try {
      return store.getItem(key)
    } catch {
      return null
    }
  },
  set(store, key, value) {
    try {
      store.setItem(key, value)
    } catch {
      /* ignore */
    }
  },
  del(store, key) {
    try {
      store.removeItem(key)
    } catch {
      /* ignore */
    }
  },
}

const isSignedOut = () => safe.get(sessionStorage, SIGNED_OUT) === '1'

/** The token this tab sends. Pins the browser-default session on first call. */
export function getToken() {
  if (isSignedOut()) return null
  let t = safe.get(sessionStorage, 'token')
  if (t) return t
  t = safe.get(localStorage, 'token')
  if (t) safe.set(sessionStorage, 'token', t) // pin for this tab
  return t
}

/** The cached user JSON this tab renders. Same pinning rule as getToken. */
export function getUserJson() {
  if (isSignedOut()) return null
  let u = safe.get(sessionStorage, 'user')
  if (u) return u
  u = safe.get(localStorage, 'user')
  if (u) safe.set(sessionStorage, 'user', u)
  return u
}

/**
 * Persist a login for this tab AND as the browser default.
 * `userJson` omitted → drop the cached profile (caller refetches /auth/me).
 */
export function setSession(token, userJson) {
  safe.del(sessionStorage, SIGNED_OUT)
  safe.set(localStorage, 'token', token)
  safe.set(sessionStorage, 'token', token)
  if (userJson) {
    safe.set(localStorage, 'user', userJson)
    safe.set(sessionStorage, 'user', userJson)
  } else {
    safe.del(localStorage, 'user')
    safe.del(sessionStorage, 'user')
  }
}

/**
 * End this tab's session (logout, or a 401 on this tab's token).
 * The browser default is dropped only when it holds this same token, and the
 * signed-out guard keeps this tab from adopting a different account's default.
 */
export function clearSession() {
  const mine = safe.get(sessionStorage, 'token')
  safe.del(sessionStorage, 'token')
  safe.del(sessionStorage, 'user')
  safe.set(sessionStorage, SIGNED_OUT, '1')
  const shared = safe.get(localStorage, 'token')
  if (!mine || shared === mine) {
    safe.del(localStorage, 'token')
    safe.del(localStorage, 'user')
  }
}
