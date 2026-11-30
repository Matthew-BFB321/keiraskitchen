// The browse tab she was last on ('/' Inspire or '/recipes'), so Back from a
// recipe, cook mode, the builder or import returns there. Memory only.
const TABS = ['/', '/recipes']
let lastTab = '/'

export function rememberTab(path) {
  if (TABS.includes(path)) lastTab = path
}

export function getLastTab() {
  return lastTab
}
