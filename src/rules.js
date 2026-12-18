// Times are local Taiwan wall-clock HH:mm. The end of a window is inclusive.
export function inWindow(time, start, end) {
  if (![time, start, end].every(v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v))) return false;
  return start <= end ? time >= start && time <= end : time >= start || time <= end;
}

export function evaluate(route, vehicle) {
  const rules = route.rules;
  if (rules.bannedClasses.includes(vehicle.class)) {
    return { status: 'red', label: '禁行', reason: '此車型禁止通行' };
  }
  if (rules.maxAge != null && Number(vehicle.age) > rules.maxAge) {
    return { status: 'red', label: '禁行', reason: `車齡超過 ${rules.maxAge} 年` };
  }
  if (rules.openWindow && !inWindow(vehicle.time, rules.openWindow[0], rules.openWindow[1])) {
    return { status: 'yellow', label: '時段管制', reason: `僅 ${rules.openWindow.join('–')} 開放，目前時段不可通行` };
  }
  if (rules.permit) return { status: 'yellow', label: '需通行證', reason: '須事先確認並申請通行許可' };
  return { status: 'green', label: '符合示範條件', reason: '符合目前示範車型與時段條件' };
}

export function distanceKm(a, b) {
  const rad = x => x * Math.PI / 180;
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function interpolatePath(points, progress) {
  const lengths = points.slice(1).map((point, i) => distanceKm(points[i], point));
  let remaining = lengths.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, progress));
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] ? Math.min(1, remaining / lengths[i]) : 0;
      return points[i].map((v, j) => v + (points[i + 1][j] - v) * t);
    }
    remaining -= lengths[i];
  }
  return points[0];
}
