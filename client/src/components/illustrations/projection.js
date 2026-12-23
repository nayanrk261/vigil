export function projectIso(x, y, z = 0, originX = 320, originY = 120) {
  return {
    x: originX + x - y,
    y: originY + (x + y) / 2 - z,
  };
}

export function points(...values) {
  return values.map((point) => `${point.x},${point.y}`).join(' ');
}
