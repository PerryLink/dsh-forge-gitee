/**
 * Cordis plugin entry and library exports for `dsh-forge-gitee`.
 *
 * As a library:
 *   import { GiteeProvider } from 'dsh-forge-gitee'
 *   ctx.forge.register(new GiteeProvider({ hosts: ['gitee.com'], tokenEnv: 'GITEE_TOKEN' }))
 *
 * As a DSH plugin (Cordis row `name: dsh-forge-gitee`), this module registers a Gitee provider
 * with the `forge` service and unregisters it when its fiber is disposed.
 */

import { GiteeProvider } from './provider.js'

export { GiteeProvider }
export { DEFAULT_CONFIG, AUTH_MODES, SUPPORTED_MERGE_METHODS, resolveOptions, resolveToken } from './config.js'
export { changeRequestKey, FORGE } from './keys.js'
export {
  checkedRepository, checkedRepositoryParts, encodePath, encodeSegment, isCommit, isHost, isSegment, parseChangeRequestUrl, parseRemoteUrl,
} from './urls.js'

/** Cordis plugin name. */
export const name = 'forge-gitee'

/** Cordis service dependency: the forge registry must be present. */
export const inject = ['forge']

/**
 * Register the Gitee provider with `ctx.forge` as an effect on this plugin's fiber.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx - Cordis context with the `forge` service.
 * @param {Record<string, any>} [config] - provider options; see README for the full list.
 * @returns {void}
 */
export function apply(ctx, config = {}) {
  const fiber = ctx?.fiber
  if (fiber?.isDisposed || fiber?.signal?.aborted) return
  const provider = new GiteeProvider(config)
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => {
      const dispose = ctx.forge.register(provider)
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    }, 'forge-gitee: provider')
  } else {
    ctx.forge.register(provider)
  }
}
