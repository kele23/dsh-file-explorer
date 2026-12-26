/**
 * Host half of the file system explorer bundle.
 *
 * Declares the persisted explorer preferences so the Web client can read and
 * write them through the Host settings form, and opts out of the automatic
 * settings page because the explorer renders its own compact panel. The
 * explorer interface itself lives in the Client half (./client.js).
 */
import Schema from '@deepseek-ai/schemastery'

/** Runtime explorer preferences persisted in the profile configuration. */
export const Config = Schema.object({
  /** Whether hidden folders and projects are listed. */
  showHidden: Schema.boolean().default(false).volatile(),
  /** Absolute starting folder; an empty string starts at the Host home. */
  rootPath: Schema.string().default('').volatile(),
})

/**
 * Register the settings presentation policy while the Host serves settings.
 * @param ctx - Host plugin context.
 */
export function apply(ctx) {
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
}
