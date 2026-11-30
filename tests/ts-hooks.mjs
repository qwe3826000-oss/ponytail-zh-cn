// Band helpers import siblings without an extension. Resolve those to .ts so Node can run them.
import { registerHooks } from 'node:module'

try {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (!/^\.{1,2}\//.test(specifier) || /\.[cm]?[jt]sx?$/.test(specifier)) return nextResolve(specifier, context)
      for (const ext of ['.ts', '.tsx', '.js']) {
        try {
          return nextResolve(specifier + ext, context)
        } catch {}
      }
      return nextResolve(specifier, context)
    },
  })
} catch {
  // Older Node without registerHooks: the band tests skip themselves.
}
