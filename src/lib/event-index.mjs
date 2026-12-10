// Build and browser use the same bounded index calculation. Missing inputs
// contribute no index points; they are not claims of zero actual attendance.
const weights = { linkedin: 50, attendance: 30, exhibitors: 10, speakers: 10 };
const limits = {
  linkedin: 1_000_000,
  attendance: 200_000,
  exhibitors: 10_000,
  speakers: 5_000,
};
/** @param {Array<{type: keyof typeof weights, value:number, scope?:string, asOf?:string}>} metrics @param {boolean} sharedSeries */
export function eligibleIndexMetrics(metrics, sharedSeries = false) {
  const eligible = metrics.filter(
    (m) =>
      m.scope !== "organizer" &&
      !(sharedSeries && m.scope === "series") &&
      Number.isFinite(m.value) &&
      m.value >= 0,
  );
  return Object.keys(weights).flatMap((type) => {
    const candidates = eligible
      .filter((m) => m.type === type)
      .sort((a, b) => (b.asOf || "").localeCompare(a.asOf || ""));
    return candidates.length ? [candidates[0]] : [];
  });
}
/** @param {Array<{type: keyof typeof weights, value:number}>} metrics */
export function calculateEventIndex(metrics) {
  return {
    score: Math.round(
      metrics.reduce(
        (sum, m) =>
          sum +
          weights[m.type] *
            Math.min(
              1,
              Math.log10(1 + m.value) / Math.log10(1 + limits[m.type]),
            ),
        0,
      ),
    ),
    signals: metrics.length,
  };
}
