export type DataGovResponse<T = Record<string, unknown>> = {
  records: T[];
  total?: number;
  count?: number;
  offset?: number;
  limit?: number;
  raw: unknown;
};

export async function fetchDataGovResource<T = Record<string, unknown>>(
  resourceId: string,
  options: { offset?: number; limit?: number } = {},
): Promise<DataGovResponse<T>> {
  const apiKey = process.env.DATA_GOV_API_KEY;
  if (!apiKey) throw new Error("DATA_GOV_API_KEY is not configured.");
  if (!resourceId) throw new Error("A verified Data.gov.in resource ID is required.");

  const url = new URL(`https://api.data.gov.in/resource/${encodeURIComponent(resourceId)}`);
  url.searchParams.set("api-key", apiKey);
  url.searchParams.set("format", "json");
  url.searchParams.set("offset", String(options.offset ?? 0));
  url.searchParams.set("limit", String(options.limit ?? 100));

  const response = await fetch(url, { cache: "no-store" });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Data.gov.in returned HTTP ${response.status}: ${text.slice(0, 400)}`);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error("Data.gov.in response was not valid JSON.");
  }

  const records = Array.isArray(payload.records) ? (payload.records as T[]) : [];
  if (!Array.isArray(payload.records)) {
    const message = typeof payload.message === "string" ? payload.message : "No records array was returned.";
    throw new Error(`Data.gov.in resource response is unusable: ${message}`);
  }

  const total = typeof payload.total === "number" ? payload.total : undefined;
  const count = typeof payload.count === "number" ? payload.count : records.length;
  return {
    records,
    total,
    count,
    offset: typeof payload.offset === "number" ? payload.offset : options.offset ?? 0,
    limit: typeof payload.limit === "number" ? payload.limit : options.limit ?? 100,
    raw: payload,
  };
}
