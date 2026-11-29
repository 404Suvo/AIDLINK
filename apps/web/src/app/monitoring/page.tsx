"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { SourceBadge } from "@/components/ui/Badge";
import { apiRequest } from "@/lib/api";
import { useWebSocket } from "@/lib/use-websocket";
import { LatestTelemetryOverview, TelemetryMetric, TelemetryReading } from "@/types";
import {
  Activity,
  Calendar,
  Clock,
  Droplets,
  Filter,
  RefreshCw,
  Thermometer,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function MonitoringPage() {
  const [sections, setSections] = useState<LatestTelemetryOverview[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<string>("");
  const [history, setHistory] = useState<TelemetryReading[]>([]);
  const [timeRange, setTimeRange] = useState<string>("1h");
  const [isLoading, setIsLoading] = useState(true);

  const { isConnected } = useWebSocket((msg) => {
    if (msg.type === "PHYSICAL_TELEMETRY_RECEIVED" || msg.type === "SIMULATED_TELEMETRY_UPDATED") {
      if (msg.section_id === selectedSectionId) {
        loadHistory();
      }
      loadSections();
    }
  });

  useEffect(() => {
    loadSections();
  }, []);

  useEffect(() => {
    if (selectedSectionId) {
      loadHistory();
      const interval = setInterval(loadHistory, 5000);
      return () => clearInterval(interval);
    }
  }, [selectedSectionId, timeRange]);

  async function loadSections() {
    try {
      const data = await apiRequest<LatestTelemetryOverview[]>("/telemetry/latest");
      setSections(data);
      if (data.length > 0 && !selectedSectionId) {
        setSelectedSectionId(data[0].section_id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadHistory() {
    if (!selectedSectionId) return;
    try {
      const params = new URLSearchParams({
        section_id: selectedSectionId,
        limit: "100",
      });
      const data = await apiRequest<TelemetryReading[]>(`/telemetry/history?${params.toString()}`);
      setHistory(data.reverse());
    } catch (err) {
      console.error(err);
    }
  }

  const currentSection = sections.find((s) => s.section_id === selectedSectionId);

  // Prepare chart dataset
  const chartData = history.map((item) => ({
    time: new Date(item.received_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    value: item.value,
    metric: item.metric,
    source: item.source,
  }));

  const tempData = chartData.filter((d) => d.metric === "TEMPERATURE");
  const humData = chartData.filter((d) => d.metric === "HUMIDITY");

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Environmental Telemetry Monitoring</h1>
              {currentSection && (
                currentSection.has_physical_data ? (
                  <SourceBadge source="PHYSICAL" />
                ) : (
                  <SourceBadge source="SIMULATED" />
                )
              )}
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Time-series temperature and humidity telemetry with strict source segregation and freshness tracking.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                isConnected
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs"
                  : "bg-slate-100 text-slate-500 border border-slate-200"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                }`}
              />
              {isConnected ? "Live Stream" : "Connecting..."}
            </span>

            {/* Section selector */}
            <select
              value={selectedSectionId}
              onChange={(e) => setSelectedSectionId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-forest-500"
            >
              {sections.map((sec) => (
                <option key={sec.section_id} value={sec.section_id}>
                  {sec.farm_name} • {sec.shed_name} • {sec.section_name}
                </option>
              ))}
            </select>

            <button
              onClick={() => {
                loadSections();
                loadHistory();
              }}
              className="p-2 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg shadow-2xs transition"
              title="Refresh Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Gauges for Selected Section */}
        {currentSection && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Temperature Gauge */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Live Temperature</span>
                <span className="p-2 rounded-lg bg-orange-50 text-orange-600">
                  <Thermometer className="w-5 h-5" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {currentSection.temperature_c !== undefined && currentSection.temperature_c !== null
                    ? `${currentSection.temperature_c.toFixed(1)}`
                    : "—"}
                </span>
                <span className="text-sm font-semibold text-slate-500">°C</span>
              </div>
              <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Updated:{" "}
                {currentSection.last_reading_at
                  ? new Date(currentSection.last_reading_at).toLocaleTimeString()
                  : "No readings"}
              </div>
            </div>

            {/* Humidity Gauge */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Live Humidity</span>
                <span className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <Droplets className="w-5 h-5" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {currentSection.humidity_pct !== undefined && currentSection.humidity_pct !== null
                    ? `${currentSection.humidity_pct.toFixed(1)}`
                    : "—"}
                </span>
                <span className="text-sm font-semibold text-slate-500">% RH</span>
              </div>
              <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Updated:{" "}
                {currentSection.last_reading_at
                  ? new Date(currentSection.last_reading_at).toLocaleTimeString()
                  : "No readings"}
              </div>
            </div>

            {/* Hardware & Mapping Context */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Data Source & Mapping</span>
                {currentSection.has_physical_data ? (
                  <SourceBadge source="PHYSICAL" />
                ) : (
                  <SourceBadge source="SIMULATED" />
                )}
              </div>
              <div className="mt-2 space-y-1 text-xs">
                <div>
                  <span className="text-slate-500">Device ID:</span>{" "}
                  <span className="font-mono font-bold text-slate-800">
                    {currentSection.active_device_id || "None Assigned"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Shed / Section:</span>{" "}
                  <span className="font-semibold text-slate-800">
                    {currentSection.shed_name} • {currentSection.section_name}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 pt-1">
                  {currentSection.has_physical_data
                    ? "Verified live telemetry received via Mosquitto MQTT."
                    : "Simulated demonstration section (separate pipeline)."}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Temperature Chart */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Thermometer className="w-5 h-5 text-orange-500" />
                <h3 className="font-bold text-slate-900 text-sm">Temperature (°C) Over Time</h3>
              </div>
              <span className="text-xs text-slate-400">Time-series history</span>
            </div>

            <div className="h-64 w-full">
              {tempData.length === 0 ? (
                <div className="flex items-center justify-center h-full text-slate-400 text-xs">
                  No temperature records recorded for this section yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={tempData}>
                    <defs>
                      <linearGradient id="tempGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} domain={["auto", "auto"]} unit="°C" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#ea580c"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#tempGradient)"
                      name="Temperature (°C)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Humidity Chart */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Droplets className="w-5 h-5 text-blue-500" />
                <h3 className="font-bold text-slate-900 text-sm">Relative Humidity (% RH) Over Time</h3>
              </div>
              <span className="text-xs text-slate-400">Time-series history</span>
            </div>

            <div className="h-64 w-full">
              {humData.length === 0 ? (
                <div className="flex items-center justify-center h-full text-slate-400 text-xs">
                  No humidity records recorded for this section yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={humData}>
                    <defs>
                      <linearGradient id="humGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} domain={["auto", "auto"]} unit="%" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#2563eb"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#humGradient)"
                      name="Humidity (%)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Telemetry Log Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50">
            <h3 className="font-bold text-slate-800 text-sm">Recent Telemetry Ingestion Log</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Timestamp (UTC)</th>
                  <th className="px-5 py-3 font-semibold">Metric</th>
                  <th className="px-5 py-3 font-semibold">Reading Value</th>
                  <th className="px-5 py-3 font-semibold">Data Source</th>
                  <th className="px-5 py-3 font-semibold">Sequence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                      No telemetry readings available in this time range.
                    </td>
                  </tr>
                ) : (
                  history.slice(0, 15).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-2.5 font-mono text-slate-600">
                        {new Date(row.received_at).toISOString()}
                      </td>
                      <td className="px-5 py-2.5 font-medium text-slate-800">{row.metric}</td>
                      <td className="px-5 py-2.5 font-bold text-slate-900">
                        {row.value.toFixed(1)} {row.unit}
                      </td>
                      <td className="px-5 py-2.5">
                        <SourceBadge source={row.source} />
                      </td>
                      <td className="px-5 py-2.5 font-mono text-slate-500">{row.sequence ?? "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
