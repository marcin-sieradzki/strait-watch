/** The Overview files the bake writes into `web/public/terrain` (`bake/src/terrain-files.ts`). */
export const OVERVIEW_URL = '/terrain/overview.bin'
/** The same coast at about a quarter of the points, for phones. */
export const PHONE_OVERVIEW_URL = '/terrain/overview-phone.bin'

const PHONE_WIDTH = 600
const PHONE_HEIGHT = 500

/**
 * A phone's viewport, portrait or landscape, and every other one. The page preloads each Overview
 * file under its media query, so the browser starts the right download before any script runs.
 */
export const PHONE_VIEWPORT = `(max-width: ${PHONE_WIDTH}px), (max-height: ${PHONE_HEIGHT}px)`
export const DESKTOP_VIEWPORT = `(min-width: ${PHONE_WIDTH + 1}px) and (min-height: ${PHONE_HEIGHT + 1}px)`

/** The most memory, in GB, that still gets the phone Overview (`navigator.deviceMemory`). */
const PHONE_MEMORY = 2

/**
 * Which Overview file a visitor gets: the phone one on a phone's viewport, or on a device with
 * little memory whatever its viewport. Browsers that don't report their memory (Safari, Firefox)
 * go by the viewport alone.
 */
export function chooseOverview(device: {
  /** Whether `PHONE_VIEWPORT` matches. */
  phoneViewport: boolean
  /** `navigator.deviceMemory`, in GB, where the browser reports it. */
  deviceMemory: number | undefined
}): string {
  const lowMemory = device.deviceMemory !== undefined && device.deviceMemory <= PHONE_MEMORY
  return device.phoneViewport || lowMemory ? PHONE_OVERVIEW_URL : OVERVIEW_URL
}
