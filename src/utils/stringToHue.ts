function hasher(acc: number, chr: string): number {
  // (| 0) converts to 32bit integer
  return ((acc << 5) - acc + chr.charCodeAt(0)) | 0
}

/** A stable hue (0-359) for a string, e.g. to give each tag its own colour. */
export default function stringToHue(text: string): number {
  // '-' adds an extra iteration. Similar tags ending in -1, -2, etc makes hash results too close.
  const hash = [...text, '-'].reduce(hasher, 0)
  return Math.abs(hash) % 360
}
