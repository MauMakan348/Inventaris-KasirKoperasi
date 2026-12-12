import * as THREE from 'three'

const TRACK_CONFIG = {
  points: [
    [-3.5, 0.2, 0],
    [-2.3, 1.8, 0],
    [-0.2, 2.3, 0],
    [2.2, 1.5, 0],
    [3.6, -0.2, 0],
    [2.5, -1.9, 0],
    [0.2, -2.5, 0],
    [-2.4, -1.7, 0],
  ],
  tension: 0.45,
  sideOffset: 0.72,
}

let trackCurve

export function getTrackCurve() {
  if (!trackCurve) {
    trackCurve = new THREE.CatmullRomCurve3(
      TRACK_CONFIG.points.map(([x, y, z]) => new THREE.Vector3(x, z, y)),
      true,
      'catmullrom',
      TRACK_CONFIG.tension,
    )
  }

  return trackCurve
}

export function getTrackPoint(t, target = new THREE.Vector3()) {
  return getTrackCurve().getPointAt((t % 1 + 1) % 1, target)
}

export function getTrackTangent(t, target = new THREE.Vector3()) {
  return getTrackCurve().getTangentAt((t % 1 + 1) % 1, target).normalize()
}

export function getTrackSideOffset(t, side = 1, distance = TRACK_CONFIG.sideOffset, target = new THREE.Vector3()) {
  const point = getTrackPoint(t, target)
  const tangent = getTrackTangent(t)
  const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize()

  return point.addScaledVector(normal, side * distance)
}
