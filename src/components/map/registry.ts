/** The subset of a map that export needs; satisfied by MapLibre and by the Canvas 2D fallback. */
export interface MapHandle {
  getCanvas(): HTMLCanvasElement
  getCenter(): { lng: number; lat: number }
  getZoom(): number
  getBearing(): number
  triggerRepaint(): void
}

let current: MapHandle | null = null

export function registerMap(map: MapHandle | null) {
  current = map
}

export function getMap(): MapHandle | null {
  return current
}
