const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const api = {
  health: () => request("/health"),

  // Factors
  listFactors: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/factors${qs ? `?${qs}` : ""}`);
  },
  lookupFactor: ({ scope, activity_name, activity_unit, activity_date }) => {
    const qs = new URLSearchParams({ scope, activity_name, activity_unit, activity_date }).toString();
    return request(`/factors/lookup?${qs}`);
  },

  // Analytics
  getYoY: (currentYear = 2024, previousYear = 2023, dataSource = "clean") =>
    request(`/analytics/yoy?current_year=${currentYear}&previous_year=${previousYear}&scopes=Scope%201,Scope%202&data_source=${encodeURIComponent(dataSource)}`),
  getIntensity: (year = 2024, metricName = "Tons of Steel Produced", dataSource = "clean") =>
    request(`/analytics/intensity?year=${year}&metric_name=${encodeURIComponent(metricName)}&scopes=Scope%201,Scope%202&data_source=${encodeURIComponent(dataSource)}`),
  getHotspots: (year = 2024, scope = "All", dataSource = "clean") =>
    request(`/analytics/hotspots?year=${year}&scope=${encodeURIComponent(scope)}&top_n=6&data_source=${encodeURIComponent(dataSource)}`),
  getMonthly: (year = 2024, dataSource = "clean") =>
    request(`/analytics/monthly?year=${year}&scopes=Scope%201,Scope%202&data_source=${encodeURIComponent(dataSource)}`),
  getHistoricalAccuracy: (dataSource = "clean") =>
    request(`/analytics/historical-accuracy?data_source=${encodeURIComponent(dataSource)}`),

  // Records
  listRecords: (params = {}) => {
    const cleaned = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined));
    const qs = new URLSearchParams(cleaned).toString();
    return request(`/records${qs ? `?${qs}` : ""}`);
  },
  createRecord: (payload) =>
    request("/records", { method: "POST", body: JSON.stringify(payload) }),
  overrideRecord: (id, payload) =>
    request(`/records/${id}/override`, { method: "PATCH", body: JSON.stringify(payload) }),
  revertOverride: (id, payload) =>
    request(`/records/${id}/override`, { method: "DELETE", body: JSON.stringify(payload) }),

  // Business Metrics
  listMetrics: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/metrics${qs ? `?${qs}` : ""}`);
  },
  createMetric: (payload) =>
    request("/metrics", { method: "POST", body: JSON.stringify(payload) }),

  // Audit & quality issues
  listAuditLogs: (limit = 100) => request(`/audit-logs?limit=${limit}`),
  listQualityIssues: (params = {}) => {
    const cleaned = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== "all"));
    const qs = new URLSearchParams(cleaned).toString();
    return request(`/quality-issues${qs ? `?${qs}` : ""}`);
  },
};
