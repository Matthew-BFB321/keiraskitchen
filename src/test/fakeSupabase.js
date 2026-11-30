/*
 * A small stand-in for the Supabase client in tests. Records every query
 * and answers it from a queue (`respondWith`) or with a sensible default:
 * a select returns `rows`, a write returns one row so it counts as saved.
 */
export function createFakeSupabase() {
  const fake = {
    rows: [],
    calls: [],
    queue: [],
    respondWith(response) {
      fake.queue.push(response)
    },
    reset() {
      fake.rows = []
      fake.calls = []
      fake.queue = []
      fake.storageCalls = []
    },
    // Storage: records calls; `storageRespond` can override any of them.
    storageCalls: [],
    storageRespond: {},
    storage: {
      from(bucket) {
        const call = (op) => async (...args) => {
          fake.storageCalls.push({ bucket, op, args })
          const override = fake.storageRespond[op]
          if (override) return typeof override === 'function' ? override(...args) : override
          if (op === 'createSignedUrls') {
            return { data: args[0].map((path) => ({ path, signedUrl: `https://signed.example/${path}?token=t`, error: null })), error: null }
          }
          if (op === 'download') return { data: new Blob([`photo of ${args[0]}`], { type: 'image/webp' }), error: null }
          return { data: {}, error: null }
        }
        return {
          upload: call('upload'),
          remove: call('remove'),
          createSignedUrls: call('createSignedUrls'),
          download: call('download'),
        }
      },
    },
    from(table) {
      const call = { table, ops: [] }
      fake.calls.push(call)
      const builder = {}
      for (const op of ['select', 'insert', 'update', 'delete', 'eq', 'order']) {
        builder[op] = (...args) => {
          call.ops.push([op, ...args])
          return builder
        }
      }
      builder.then = (resolve, reject) => {
        const queued = fake.queue.length ? fake.queue.shift() : null
        const response = queued
          ? typeof queued === 'function'
            ? queued(call)
            : queued
          : call.ops[0][0] === 'select'
            ? { data: fake.rows, error: null }
            : { data: [{ id: 'saved' }], error: null }
        return Promise.resolve(response).then(resolve, reject)
      }
      return builder
    },
  }
  return fake
}

// localStorage for Node, where tests run.
export function installLocalStorage() {
  const items = new Map()
  globalThis.localStorage = {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
    clear: () => items.clear(),
  }
  return items
}

// Lets background writes (and their undo) finish.
export const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
