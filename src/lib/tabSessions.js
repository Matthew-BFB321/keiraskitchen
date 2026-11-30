/*
 * What the two browse tabs remember for this app session (memory only, so a
 * reload or relaunch starts fresh; signing out clears it):
 *   inspire: the shuffled order, selected tag and scroll position
 *   recipes: the search text, selected tag and scroll position
 * Coming back from a recipe then shows the tab exactly as she left it.
 */

const fresh = () => ({
  inspire: { order: null, tag: null, scrollY: 0 },
  recipes: { query: '', tag: null, scrollY: 0 },
})

let sessions = fresh()

export function getTabState(tab) {
  return sessions[tab]
}

export function saveTabState(tab, patch) {
  sessions[tab] = { ...sessions[tab], ...patch }
}

export function resetTabSessions() {
  sessions = fresh()
}

// Fisher–Yates on a copy. random is injectable so tests are repeatable.
export function shuffleIds(ids, random = Math.random) {
  const out = [...ids]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/*
 * The recipes in this session's shuffled order. Shuffles once; after that the
 * order is kept. Deleted recipes drop out; recipes added since go first so a
 * new one is easy to find.
 */
export function inspireOrder(recipes, random = Math.random) {
  const { order } = sessions.inspire
  if (!order) return reshuffle(recipes, random)
  const byId = new Map(recipes.map((r) => [r.id, r]))
  const known = new Set(order)
  const added = recipes.filter((r) => !known.has(r.id))
  const kept = order.filter((id) => byId.has(id))
  const next = [...added.map((r) => r.id), ...kept]
  if (next.length !== order.length || added.length > 0) saveTabState('inspire', { order: next })
  return next.map((id) => byId.get(id))
}

// A new order (the Shuffle button).
export function reshuffle(recipes, random = Math.random) {
  const order = shuffleIds(
    recipes.map((r) => r.id),
    random,
  )
  saveTabState('inspire', { order })
  const byId = new Map(recipes.map((r) => [r.id, r]))
  return order.map((id) => byId.get(id))
}
