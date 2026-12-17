import { TAU } from "./constants";

export type CaseSprings = Float64Array;

export function createCaseSprings(): CaseSprings {
  return new Float64Array(9);
}

export function resetCaseSprings(springs: CaseSprings) {
  springs.fill(0);
}

function expApprox(x: number) {
  return 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
}

export function dampValue(
  current: number,
  target: number,
  smoothTime: number,
  dt: number,
  velocities: CaseSprings,
  index: number,
  eps = 0.001
): [number, boolean] {
  if (smoothTime <= 0) {
    velocities[index] = 0;
    return [target, false];
  }
  const velocity = velocities[index];
  const diff = current - target;
  if (Math.abs(diff) <= eps && Math.abs(velocity) <= eps) {
    velocities[index] = 0;
    return [target, false];
  }
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * dt;
  const e = expApprox(x);
  const temp = (velocity + omega * diff) * dt;
  let nextVelocity = (velocity - omega * temp) * e;
  let next = target + (diff + temp) * e;
  if (target - current > 0 === next > target) {
    next = target;
    nextVelocity = 0;
  }
  velocities[index] = nextVelocity;
  return [next, Math.abs(next - target) > eps || Math.abs(nextVelocity) > eps];
}

export function squareUp(angle: number) {
  return Math.round(angle / TAU) * TAU;
}
