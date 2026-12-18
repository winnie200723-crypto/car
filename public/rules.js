export function evaluate(route, vehicle) {
  if ((vehicle.class === 'A' && route.banClassA) || (vehicle.class === 'B' && route.banClassB))
    return { status:'red', label:'禁行', reason:'目前車型列於禁行條件，例外須依公告確認' };
  if (route.maxVehicleAge != null && vehicle.age > route.maxVehicleAge)
    return { status:'red', label:'禁行', reason:`車齡超過 ${route.maxVehicleAge} 年` };
  if (route.permitRequired) return { status:'yellow', label:'需確認申請', reason:'管制文字涉及申請或核准，請核對適用條件' };
  if (route.timeRestriction && (!route.timeClass || route.timeClass === vehicle.class)) {
    const [start,end] = route.timeRestriction.split('-');
    const inside = start <= end ? vehicle.time >= start && vehicle.time <= end : vehicle.time >= start || vehicle.time <= end;
    const blocked = (route.timeMode === 'open' && !inside) || (route.timeMode === 'closed' && inside);
    return { status:'yellow', label:blocked ? '目前時段禁行' : '時段管制',
      reason:`涉及 ${route.timeRestriction} 時段，${blocked ? '目前時段不可通行' : '請核對公告適用條件'}` };
  }
  if (route.needsReview) return { status:'yellow', label:'需確認', reason:'管制文字含條件或需人工核對' };
  return { status:'green', label:'符合示範條件', reason:'未發現目前車型或車齡禁行條件，仍須核對公告' };
}
export function distanceKm(a,b) {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(b[0]-a[0]), dLng = rad(b[1]-a[1]);
  const h = Math.sin(dLat/2)**2 + Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(dLng/2)**2;
  return 12742 * Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));
}
export function interpolate(points, progress) {
  if (points.length < 2) return points[0];
  const lengths = points.slice(1).map((p,i) => distanceKm(points[i],p));
  let left = lengths.reduce((a,b)=>a+b,0) * Math.max(0,Math.min(1,progress));
  for (let i=0;i<lengths.length;i++) {
    if (left <= lengths[i] || i === lengths.length-1) {
      const t = lengths[i] ? Math.min(1,left/lengths[i]) : 0;
      return points[i].map((v,j)=>v+(points[i+1][j]-v)*t);
    }
    left -= lengths[i];
  }
  return points.at(-1);
}
