/* Shared namespace and constants for the A-share index panel. */
const ASH = {}

ASH.NS = 'ashareIndex'
ASH.PANEL_ID = 'ashare-index'
ASH.CHANNEL = '/ashare-index'

/** Selectable windows in trading days: up to five years. */
ASH.RANGES = [20, 60, 120, 250, 750, 1250]
ASH.DEFAULT_RANGE = 60

ASH.clamp = function (value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value
}

ASH.isNum = function (value) {
  return typeof value === 'number' && Number.isFinite(value)
}

ASH.messageOf = function (error) {
  return error instanceof Error ? error.message : String(error)
}
