import { useCallback, useEffect, useState } from "react";
import * as api from "../api/endpoints";
import type { ApiSource, ApiSourceWithKey, AlertSummary, SecurityEvent } from "../api/types";
import { statusLabel } from "../api/types";
import { EmptyState, Spinner } from "../components/States";
import { useAuth } from "../state/auth-context";

/**
 * Generate an RFC 4122 version 4 UUID for an event.
 *
 * `crypto.randomUUID` only exists in a secure context (HTTPS or localhost), so
 * it is missing when the app is served over plain HTTP, for example in the
 * browser test stack at `http://web:8080`. `crypto.getRandomValues` is always
 * available, so fall back to building the UUID from random bytes.
 */
function newEventId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Send a real ingestion request from the browser, so an operator can exercise
 * the whole pipeline without a terminal.
 *
 * The request goes to the same origin as the app (the nginx proxy forwards
 * `/ingest/` to the Ingestion API), which is why no CORS configuration is
 * needed. The source key is the only credential: this page is used by a
 * signed-in workspace member, but the ingestion endpoint itself does not use
 * the session cookie.
 */

type Burst = "none" | "failed-login" | "volume" | "denial";

const BURST_LABELS: Record<Burst, string> = {
  none: "Single event",
  "failed-login": "5 failed logins (failed_login_burst)",
  volume: "101 requests (high_request_volume)",
  denial: "10 access denials (repeated_access_denial)",
};

const BURST_COUNTS: Record<Burst, number> = {
  none: 1,
  "failed-login": 5,
  volume: 101,
  denial: 10,
};

interface IngestResult {
  event_id: string;
  status: "accepted" | "duplicate";
  received_at: string;
}

export function PlaygroundPage() {
  const { activeWorkspaceId } = useAuth();

  const [sources, setSources] = useState<ApiSource[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [key, setKey] = useState<ApiSourceWithKey | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);

  const [ip, setIp] = useState("198.51.100.60");
  const [route, setRoute] = useState("/api/products");
  const [method, setMethod] = useState("GET");
  const [statusCode, setStatusCode] = useState("200");
  const [eventType, setEventType] = useState<"request" | "login_failed">("request");
  const [burst, setBurst] = useState<Burst>("none");

  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<IngestResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newAlert, setNewAlert] = useState<AlertSummary | null>(null);
  const [latestEvents, setLatestEvents] = useState<SecurityEvent[]>([]);

  const loadSources = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      setSources(await api.listSources(activeWorkspaceId));
      setSourceError(null);
    } catch (caught) {
      setSourceError(caught instanceof Error ? caught.message : "Could not load the sources.");
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  async function revealKey() {
    if (!activeWorkspaceId || sourceId === "") return;
    setBusy(true);
    setError(null);
    try {
      // Rotation is the only way to get the raw key again, and the previous
      // key stops working atomically, so the playground warns before doing it.
      setKey(await api.rotateSourceKey(activeWorkspaceId, sourceId));
      await loadSources();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not obtain the key.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!key || !activeWorkspaceId) return;
    setBusy(true);
    setError(null);
    setNewAlert(null);
    setResults([]);
    const count = BURST_COUNTS[burst];
    const sent: IngestResult[] = [];
    try {
      for (let index = 0; index < count; index += 1) {
        const response = await fetch("/ingest/v1/events", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Source-Key": key.ingestion_key },
          body: JSON.stringify({
            event_id: newEventId(),
            event_type: burst === "failed-login" ? "login_failed" : eventType,
            occurred_at: new Date().toISOString(),
            source_ip: ip,
            route_template: route,
            method,
            status_code:
              burst === "failed-login" ? 401 : burst === "denial" ? 403 : Number(statusCode),
            duration_ms: 5,
          }),
        });
        const text = await response.text();
        if (!response.ok) {
          setResults(sent);
          throw new Error(text || `Ingestion failed with status ${response.status}.`);
        }
        sent.push(JSON.parse(text) as IngestResult);
      }
      setResults(sent);

      // Give the detector time, then show what it produced. The detector is a
      // separate process with its own queue, so poll instead of assuming a
      // fixed delay is always enough.
      let fresh: AlertSummary | null = null;
      let events: SecurityEvent[] = [];
      for (let attempt = 0; attempt < 20; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const [eventPage, alertPage] = await Promise.all([
          api.listEvents(activeWorkspaceId, { source_id: sourceId, source_ip: ip, limit: 5 }),
          api.listAlerts(activeWorkspaceId, { source_id: sourceId, limit: 50 }),
        ]);
        events = eventPage.items;
        fresh = alertPage.items.find((alert) => alert.source_ip === ip) ?? null;
        if (fresh) break;
      }
      setLatestEvents(events);
      setNewAlert(fresh);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The ingestion request failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!activeWorkspaceId) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Create a workspace and a source before sending test events."
      />
    );
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Ingestion playground</h1>
        <p className="text-sm text-slate-400">
          Send metadata to the ingestion endpoint from the browser, then check what the
          detector produced. No terminal required.
        </p>
      </div>

      <div className="panel space-y-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <label className="label" htmlFor="playground-source">
              Source
            </label>
            <select
              id="playground-source"
              className="input"
              value={sourceId}
              onChange={(event) => {
                setSourceId(event.target.value);
                setKey(null);
              }}
            >
              <option value="">Select a source…</option>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label} ({source.key_prefix}) {source.is_active ? "" : "— revoked"}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn"
            disabled={busy || sourceId === ""}
            onClick={() => void revealKey()}
          >
            {busy ? <Spinner /> : null} Rotate and reveal key
          </button>
        </div>

        {sourceError ? (
          <p role="alert" className="text-sm text-rose-300">
            {sourceError}
          </p>
        ) : null}

        {key ? (
          <p className="text-sm text-amber-200">
            Key active: <code className="font-mono text-xs">{key.key_prefix}…</code> — the
            previous key no longer works.
          </p>
        ) : (
          <p className="text-sm text-slate-400">
            The raw key is only shown once. This button rotates it (the old key stops
            working immediately) so the playground can authenticate.
          </p>
        )}
      </div>

      <div className="panel grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="label" htmlFor="pg-ip">
            Source IP
          </label>
          <input id="pg-ip" className="input" value={ip} onChange={(e) => setIp(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pg-route">
            Route template
          </label>
          <input
            id="pg-route"
            className="input"
            value={route}
            onChange={(e) => setRoute(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="pg-method">
            Method
          </label>
          <select id="pg-method" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            {["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="pg-status">
            Status code
          </label>
          <input
            id="pg-status"
            className="input"
            inputMode="numeric"
            value={statusCode}
            onChange={(e) => setStatusCode(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="pg-type">
            Event type
          </label>
          <select
            id="pg-type"
            className="input"
            value={eventType}
            onChange={(e) => setEventType(e.target.value as "request" | "login_failed")}
          >
            <option value="request">request</option>
            <option value="login_failed">login_failed</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="pg-burst">
            How many to send
          </label>
          <select id="pg-burst" className="input" value={burst} onChange={(e) => setBurst(e.target.value as Burst)}>
            {(Object.keys(BURST_LABELS) as Burst[]).map((option) => (
              <option key={option} value={option}>
                {BURST_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !key}
            onClick={() => void send()}
          >
            {busy ? <Spinner /> : null} Send {BURST_COUNTS[burst]} event
            {BURST_COUNTS[burst] === 1 ? "" : "s"}
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="panel border-rose-800 bg-rose-950/40 p-4 text-sm text-rose-200">
          {error}
        </p>
      ) : null}

      {results.length > 0 ? (
        <div className="panel p-4">
          <p className="text-sm font-semibold text-emerald-200">
            {results.length} event{results.length === 1 ? "" : "s"} accepted by the ingestion API.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            First event: {results[0]?.event_id} ({results[0]?.status})
          </p>
        </div>
      ) : null}

      {newAlert ? (
        <div className="panel border-amber-800 bg-amber-950/30 p-4">
          <p className="text-sm font-semibold text-amber-200">The detector raised an alert</p>
          <p className="mt-1 text-sm text-amber-100/90">
            {newAlert.rule_key} · {statusLabel(newAlert.status)} · {newAlert.count_at_trigger}/
            {newAlert.threshold} in {newAlert.window_seconds}s from {newAlert.source_ip}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Open the Alerts page to inspect its evidence and investigate it.
          </p>
        </div>
      ) : results.length > 0 && !busy ? (
        <p className="text-sm text-slate-400">
          No new alert for this IP yet. Below the threshold the detector stays silent by design,
          and a second alert for the same rule and IP is suppressed for one window after the
          first, so try a different Source IP.
        </p>
      ) : null}

      {latestEvents.length > 0 ? (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Received</th>
                <th scope="col">IP</th>
                <th scope="col">Route</th>
                <th scope="col">Status</th>
                <th scope="col">Type</th>
              </tr>
            </thead>
            <tbody>
              {latestEvents.map((event) => (
                <tr key={event.id}>
                  <td className="text-xs">{new Date(event.received_at).toLocaleTimeString()}</td>
                  <td className="font-mono text-xs">{event.source_ip}</td>
                  <td className="font-mono text-xs">{event.route_template}</td>
                  <td>{event.status_code}</td>
                  <td>{event.event_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
