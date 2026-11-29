async function request(path, options) {
  const resp = await fetch(path, options);
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(body.detail || `Request failed (${resp.status})`);
  }
  return body;
}

export const getHealth = () => request("/api/health");

export const getMetrics = () => request("/api/metrics");

export const analyzeText = (headlines, useLlm) =>
  request("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ headlines, use_llm: useLlm }),
  });

export const analyzeCsv = (file, useLlm) => {
  const form = new FormData();
  form.append("file", file);
  return request(`/api/analyze-csv?use_llm=${useLlm}`, { method: "POST", body: form });
};
