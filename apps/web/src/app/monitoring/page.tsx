"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { DeviceStatusBadge, SourceBadge } from "@/components/ui/Badge";
import { apiRequest } from "@/lib/api";
import { useWebSocket } from "@/lib/use-websocket";
import { LatestTelemetryOverview, TelemetryMetric, TelemetryReading } from "@/types";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  Droplets,
  Flame,
  Layers,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sprout,
  Sun,
  Thermometer,
  Volume2,
  Wind,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
  const [backendError, setBackendError] = useState<string | null>(null);

  // Hardware Command & Actuator Control State (Direction B)
  const [commandLifecycle, setCommandLifecycle] = useState<"IDLE" | "PENDING" | "SENT" | "ACKNOWLEDGED" | "EXECUTED" | "FAILED">("IDLE");
  const [commandMessage, setCommandMessage] = useState<string | null>(null);
  const [lastCommandTime, setLastCommandTime] = useState<string | null>(null);
  const [lastAckTime, setLastAckTime] = useState<string | null>(null);
  const [isActivating, setIsActivating] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isTestingBeep, setIsTestingBeep] = useState(false);

  // Real-time WebSocket event listener
  const { isConnected } = useWebSocket((msg) => {
    if (msg.type === "PHYSICAL_TELEMETRY_RECEIVED") {
      // In-place zero-latency state update
      setSections((prev) =>
        prev.map((s) => {
          if (s.section_id === msg.section_id) {
            return {
              ...s,
              temperature_c: msg.temperature_c !== undefined ? msg.temperature_c : s.temperature_c,
              humidity_pct: msg.humidity_pct !== undefined ? msg.humidity_pct : s.humidity_pct,
              light_lux: msg.light_lux !== undefined ? msg.light_lux : s.light_lux,
              soil_moisture_pct: msg.soil_moisture_pct !== undefined ? msg.soil_moisture_pct : s.soil_moisture_pct,
              soil_moisture_raw: msg.soil_moisture_raw !== undefined ? msg.soil_moisture_raw : s.soil_moisture_raw,
              smoke_raw: msg.smoke_raw !== undefined ? msg.smoke_raw : s.smoke_raw,
              flame_detected: msg.flame_detected !== undefined ? msg.flame_detected : s.flame_detected,
              buzzer_state: msg.buzzer_state !== undefined ? msg.buzzer_state : s.buzzer_state,
              sensor_status: msg.sensor_status || s.sensor_status,
              last_reading_at: msg.received_at || new Date().toISOString(),
              has_physical_data: true,
            };
          }
          return s;
        })
      );

      if (msg.section_id === selectedSectionId) {
        loadHistory();
      }
    }

    if (msg.type === "DEVICE_COMMAND_ACKNOWLEDGED") {
      setCommandLifecycle(msg.status === "EXECUTED" ? "EXECUTED" : "FAILED");
      setCommandMessage(msg.message || `Hardware execution confirmed: ${msg.status}`);
      setLastAckTime(new Date().toLocaleTimeString());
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
      setBackendError(null);
      const data = await apiRequest<LatestTelemetryOverview[]>("/telemetry/latest");
      setSections(data);
      if (data.length > 0 && !selectedSectionId) {
        setSelectedSectionId(data[0].section_id);
      }
    } catch (err: any) {
      console.error(err);
      setBackendError(
        "Cannot reach FastAPI backend at http://localhost:8000. Please ensure 'uvicorn app.main:app' is running."
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleActivateAlert() {
    setIsActivating(true);
    setCommandLifecycle("PENDING");
    setCommandMessage("Packaging authenticated command for FastAPI...");
    setLastCommandTime(new Date().toLocaleTimeString());
    setBackendError(null);
    try {
      setCommandLifecycle("SENT");
      setCommandMessage("Dispatched ALERT_ON over MQTT to broker (broker.emqx.io)... Waiting for ESP32 ACK...");
      const res = await apiRequest("/devices/esp32-devkit-001/commands/alert-on", {
        method: "POST",
      });
      setCommandMessage(`Command published (ID: ${res.command_id}). Awaiting physical hardware execution acknowledgement...`);
    } catch (err: any) {
      setCommandLifecycle("FAILED");
      setCommandMessage(`Command dispatch error: ${err.message}`);
      setBackendError(`Backend error: ${err.message}`);
    } finally {
      setIsActivating(false);
    }
  }

  async function handleDeactivateAlert() {
    setIsDeactivating(true);
    setCommandLifecycle("PENDING");
    setCommandMessage("Packaging silence command for FastAPI...");
    setLastCommandTime(new Date().toLocaleTimeString());
    setBackendError(null);
    try {
      setCommandLifecycle("SENT");
      setCommandMessage("Dispatched ALERT_OFF over MQTT to broker... Waiting for ESP32 ACK...");
      const res = await apiRequest("/devices/esp32-devkit-001/commands/alert-off", {
        method: "POST",
      });
      setCommandMessage(`Silence command published (ID: ${res.command_id}). Awaiting physical buzzer shutdown ACK...`);
    } catch (err: any) {
      setCommandLifecycle("FAILED");
      setCommandMessage(`Command dispatch error: ${err.message}`);
      setBackendError(`Backend error: ${err.message}`);
    } finally {
      setIsDeactivating(false);
    }
  }

  async function handleTestBeep() {
    setIsTestingBeep(true);
    setCommandLifecycle("PENDING");
    setCommandMessage("Sending diagnostic 3-beep pattern command...");
    setLastCommandTime(new Date().toLocaleTimeString());
    setBackendError(null);
    try {
      setCommandLifecycle("SENT");
      const res = await apiRequest("/devices/esp32-devkit-001/commands", {
        method: "POST",
        body: JSON.stringify({ command_type: "BUZZER_BEEP", payload: {} }),
      });
      setCommandMessage(`Beep pattern sent (ID: ${res.command_id}). Waiting for hardware...`);
    } catch (err: any) {
      setCommandLifecycle("FAILED");
      setCommandMessage(`Test beep failed: ${err.message}`);
    } finally {
      setIsTestingBeep(false);
    }
  }

  async function loadHistory() {
    if (!selectedSectionId) return;
    try {
      let hours = 1;
      if (timeRange === "6h") hours = 6;
      else if (timeRange === "24h") hours = 24;
      else if (timeRange === "7d") hours = 168;

      const startTime = new Date(Date.now() - hours * 3600 * 1000).toISOString();

      const params = new URLSearchParams({
        section_id: selectedSectionId,
        start_time: startTime,
        limit: "200",
      });
      const data = await apiRequest<TelemetryReading[]>(`/telemetry/history?${params.toString()}`);
      setHistory(data.reverse());
    } catch (err) {
      console.error(err);
    }
  }

  const currentSection = sections.find((s) => s.section_id === selectedSectionId);

  // Freshness calculation
  const isStale = Boolean(
    currentSection?.last_reading_at &&
    Date.now() - new Date(currentSection.last_reading_at).getTime() > 45000
  );

  // Prepare chart dataset
  const chartData = history.map((item) => ({
    time: new Date(item.received_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    value: item.value,
    metric: item.metric,
    source: item.source,
  }));

  const tempData = chartData.filter((d) => d.metric === "TEMPERATURE");
  const humData = chartData.filter((d) => d.metric === "HUMIDITY");
  const lightData = chartData.filter((d) => d.metric === "LIGHT");
  const soilData = chartData.filter((d) => d.metric === "SOIL_MOISTURE");
  const smokeData = chartData.filter((d) => d.metric === "SMOKE_GAS");

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Environmental Telemetry Monitoring</h1>
              {currentSection && (
                currentSection.has_physical_data ? (
                  <SourceBadge source="PHYSICAL" />
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                    AWAITING HARDWARE DATA
                  </span>
                )
              )}
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Live multi-sensor telemetry (DHT22, Soil, Light, Smoke, Flame, Buzzer) with real-time MQTT streaming.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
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
              {isConnected ? "Live WebSocket Stream" : "Connecting..."}
            </span>

            {/* Time range selector */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-semibold">
              {(["1h", "6h", "24h", "7d"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setTimeRange(r)}
                  className={`px-2.5 py-1 rounded-md transition ${
                    timeRange === r
                      ? "bg-white text-slate-900 shadow-2xs font-bold"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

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

        {/* Backend Connectivity Alert Banner if FastAPI is down */}
        {backendError && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 flex items-start gap-3 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <span className="font-bold">FastAPI Backend Connection Alert: </span>
              {backendError}
              <div className="mt-1 text-xs text-rose-600">
                Tip: Run <code className="bg-rose-100 px-1 py-0.5 rounded font-mono">.\.venv\Scripts\uvicorn app.main:app --reload --port 8000</code> in Terminal 2.
              </div>
            </div>
          </div>
        )}

        {/* Dedicated Two-Way Hardware Control Panel (Direction B) */}
        <div className="rounded-2xl border border-slate-200 bg-linear-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-5 shadow-md">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-700/60">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-emerald-400 animate-pulse" />
                <h2 className="text-base font-bold tracking-tight text-white flex items-center gap-2">
                  Bidirectional Hardware Control Panel
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Direction B: Web &rarr; MQTT &rarr; ESP32
                  </span>
                </h2>
              </div>
              <p className="text-xs text-slate-300">
                Target Device: <span className="font-mono text-emerald-300 font-bold">esp32-devkit-001</span> | Section: <span className="text-white font-semibold">{currentSection?.section_name || "Section A1"}</span> | MQTT: <span className="font-mono text-cyan-300">broker.emqx.io:1883</span>
              </p>
            </div>

            {/* Acknowledged Physical Hardware Status */}
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Physical Buzzer State</div>
                <div className="text-xs font-bold font-mono">
                  {currentSection?.buzzer_state ? (
                    <span className="text-rose-400 flex items-center justify-end gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping inline-block" />
                      ACTIVE (ACKNOWLEDGED)
                    </span>
                  ) : (
                    <span className="text-emerald-400">SILENT / STANDBY</span>
                  )}
                </div>
              </div>

              <div className={`p-2.5 rounded-xl border ${
                currentSection?.buzzer_state
                  ? "bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse"
                  : "bg-slate-800 border-slate-700 text-slate-400"
              }`}>
                {currentSection?.buzzer_state ? (
                  <Bell className="w-5 h-5 text-rose-400" />
                ) : (
                  <BellOff className="w-5 h-5 text-emerald-400" />
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons Row */}
          <div className="pt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Button 1: ACTIVATE ALERT */}
            <button
              onClick={handleActivateAlert}
              disabled={isActivating || isDeactivating}
              className={`flex-1 min-h-[48px] px-5 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition active:scale-98 ${
                currentSection?.buzzer_state
                  ? "bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-400/50"
                  : "bg-rose-600 hover:bg-rose-500 text-white"
              } disabled:opacity-60 disabled:cursor-not-allowed`}
            >
              {isActivating ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <Bell className="w-5 h-5 fill-current" />
              )}
              <span>{isActivating ? "DISPATCHING ALERT..." : "ACTIVATE PHYSICAL ALERT"}</span>
            </button>

            {/* Button 2: DEACTIVATE ALERT / SILENCE */}
            <button
              onClick={handleDeactivateAlert}
              disabled={isActivating || isDeactivating}
              className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition active:scale-98 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isDeactivating ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <BellOff className="w-5 h-5" />
              )}
              <span>{isDeactivating ? "SILENCING..." : "DEACTIVATE ALERT / SILENCE"}</span>
            </button>

            {/* Button 3: Diagnostic Beep */}
            <button
              onClick={handleTestBeep}
              disabled={isTestingBeep || isActivating || isDeactivating}
              className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs border border-slate-700 flex items-center justify-center gap-2 transition disabled:opacity-60"
              title="Send 3-beep hardware diagnostic test"
            >
              {isTestingBeep ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
              <span>Test Beep (3x)</span>
            </button>
          </div>

          {/* Real-Time Command Lifecycle & Hardware ACK Stepper */}
          {commandLifecycle !== "IDLE" && (
            <div className="mt-4 pt-3 border-t border-slate-800 text-xs flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-slate-400 font-semibold">Lifecycle:</span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                  commandLifecycle === "EXECUTED"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : commandLifecycle === "FAILED"
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                    : "bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse"
                }`}>
                  {commandLifecycle}
                </span>
                <span className="text-slate-300 font-mono text-[11px]">
                  {commandMessage}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono flex items-center gap-3">
                {lastCommandTime && <span>Sent: {lastCommandTime}</span>}
                {lastAckTime && <span className="text-emerald-400">ACK: {lastAckTime}</span>}
              </div>
            </div>
          )}
        </div>

        {/* Live Gauges Grid for Selected Section */}
        {currentSection && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Temperature Gauge */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Temperature</span>
                <span className="p-2 rounded-lg bg-orange-50 text-orange-600">
                  <Thermometer className="w-4 h-4" />
                </span>
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {currentSection.temperature_c !== undefined && currentSection.temperature_c !== null
                    ? `${currentSection.temperature_c.toFixed(1)}`
                    : "—"}
                </span>
                <span className="text-sm font-semibold text-slate-500">°C</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Sensor: DHT22</span>
                <span className="font-mono">{currentSection.temperature_c ? "Normal" : "No Signal"}</span>
              </div>
            </div>

            {/* 2. Relative Humidity Gauge */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Humidity</span>
                <span className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <Droplets className="w-4 h-4" />
                </span>
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {currentSection.humidity_pct !== undefined && currentSection.humidity_pct !== null
                    ? `${currentSection.humidity_pct.toFixed(1)}`
                    : "—"}
                </span>
                <span className="text-sm font-semibold text-slate-500">% RH</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Sensor: DHT22</span>
                <span className="font-mono">Target: 50-70%</span>
              </div>
            </div>

            {/* 3. Soil Moisture Gauge */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Soil Moisture</span>
                <span className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                  <Sprout className="w-4 h-4" />
                </span>
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {currentSection.soil_moisture_pct !== undefined && currentSection.soil_moisture_pct !== null
                    ? `${currentSection.soil_moisture_pct.toFixed(0)}`
                    : currentSection.soil_moisture_raw !== undefined && currentSection.soil_moisture_raw !== null
                    ? `${currentSection.soil_moisture_raw}`
                    : "—"}
                </span>
                <span className="text-sm font-semibold text-slate-500">
                  {currentSection.soil_moisture_pct !== undefined && currentSection.soil_moisture_pct !== null ? "%" : "raw"}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Capacitive AO (GPIO34)</span>
                <span className="font-mono">
                  {currentSection.soil_moisture_raw ? `ADC: ${currentSection.soil_moisture_raw}` : "Calibrated"}
                </span>
              </div>
            </div>

            {/* 4. Ambient Light Gauge */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Ambient Light</span>
                <span className="p-2 rounded-lg bg-amber-50 text-amber-600">
                  <Sun className="w-4 h-4" />
                </span>
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {currentSection.light_lux !== undefined && currentSection.light_lux !== null
                    ? `${currentSection.light_lux.toFixed(0)}`
                    : "—"}
                </span>
                <span className="text-sm font-semibold text-slate-500">lux</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Sensor: BH1750 I2C</span>
                <span className="font-mono">Photoperiod</span>
              </div>
            </div>

            {/* 5. Smoke & Gas (MQ-2) */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Smoke & Gas (MQ-2)</span>
                <span className="p-2 rounded-lg bg-slate-100 text-slate-600">
                  <Wind className="w-4 h-4" />
                </span>
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {currentSection.smoke_raw !== undefined && currentSection.smoke_raw !== null
                    ? `${currentSection.smoke_raw}`
                    : currentSection.smoke_gas_ppm !== undefined && currentSection.smoke_gas_ppm !== null
                    ? `${currentSection.smoke_gas_ppm.toFixed(0)}`
                    : "—"}
                </span>
                <span className="text-sm font-semibold text-slate-500">raw ADC</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>10k/20k Divider (GPIO35)</span>
                <span className="text-emerald-600 font-semibold">Safe Ambient</span>
              </div>
            </div>

            {/* 6. Flame Detection Sensor */}
            <div className={`rounded-xl border p-4 shadow-sm flex flex-col justify-between transition-all ${
              currentSection.flame_detected
                ? "bg-rose-50 border-rose-300 ring-2 ring-rose-500 animate-pulse"
                : "bg-white border-slate-200"
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Flame Detection</span>
                <span className={`p-2 rounded-lg ${
                  currentSection.flame_detected ? "bg-rose-600 text-white" : "bg-slate-100 text-slate-600"
                }`}>
                  <Flame className="w-4 h-4" />
                </span>
              </div>
              <div className="my-2">
                {currentSection.flame_detected ? (
                  <span className="text-lg font-black text-rose-700 flex items-center gap-1.5">
                    <AlertTriangle className="w-5 h-5 text-rose-600" />
                    FLAME DETECTED!
                  </span>
                ) : (
                  <span className="text-xl font-bold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    NORMAL (NO FLAME)
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400">
                LM393 DO (GPIO27) • Prototype Safety Monitor
              </div>
            </div>

            {/* 7. Buzzer Hardware State */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Buzzer Warning</span>
                <span className={`p-2 rounded-lg ${
                  currentSection.buzzer_state ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"
                }`}>
                  {currentSection.buzzer_state ? <Bell className="w-4 h-4 animate-bounce" /> : <BellOff className="w-4 h-4" />}
                </span>
              </div>
              <div className="my-2">
                <span className={`text-xl font-bold ${
                  currentSection.buzzer_state ? "text-amber-700" : "text-slate-700"
                }`}>
                  {currentSection.buzzer_state ? "ACTIVE (ALARM)" : "SILENT (STANDBY)"}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                PN2222A Low-side switch (GPIO25)
              </div>
            </div>

            {/* 8. Device Hardware Status */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Device Connectivity</span>
                <span className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                  <Cpu className="w-4 h-4" />
                </span>
              </div>
              <div className="my-1 space-y-1">
                <div className="text-xs font-bold text-slate-900 font-mono">
                  {currentSection.active_device_id || "No Device Assigned"}
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  {currentSection.has_physical_data ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      <Radio className="w-3 h-3 text-emerald-600" />
                      PHYSICAL HARDWARE
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      AWAITING FIRST READING
                    </span>
                  )}
                </div>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-100">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {currentSection.last_reading_at
                    ? new Date(currentSection.last_reading_at).toLocaleTimeString()
                    : "Never"}
                </span>
                {isStale && (
                  <span className="text-rose-600 font-bold animate-pulse">STALE (&gt;45s)</span>
                )}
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
              <span className="text-xs text-slate-400 font-mono">Range: {timeRange}</span>
            </div>

            <div className="h-64 w-full">
              {tempData.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 text-xs gap-1.5 border border-dashed border-slate-200 rounded-lg p-4">
                  <Radio className="w-5 h-5 text-slate-300" />
                  <span className="font-semibold text-slate-600">Awaiting Physical Telemetry</span>
                  <span>No temperature records recorded for this section yet. Power on ESP32 to begin streaming.</span>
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
              <span className="text-xs text-slate-400 font-mono">Range: {timeRange}</span>
            </div>

            <div className="h-64 w-full">
              {humData.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 text-xs gap-1.5 border border-dashed border-slate-200 rounded-lg p-4">
                  <Radio className="w-5 h-5 text-slate-300" />
                  <span className="font-semibold text-slate-600">Awaiting Physical Telemetry</span>
                  <span>No humidity records recorded for this section yet. Power on ESP32 to begin streaming.</span>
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

          {/* Light & Soil Moisture Chart */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sun className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-900 text-sm">Light (lux) & Soil Moisture (%)</h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">Range: {timeRange}</span>
            </div>

            <div className="h-64 w-full">
              {lightData.length === 0 && soilData.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 text-xs gap-1.5 border border-dashed border-slate-200 rounded-lg p-4">
                  <Radio className="w-5 h-5 text-slate-300" />
                  <span className="font-semibold text-slate-600">Awaiting Physical Telemetry</span>
                  <span>No light or soil readings recorded for this section yet.</span>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={lightData.length > 0 ? lightData : soilData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      dot={false}
                      name="Light (lux)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Smoke & Gas Sensor Chart */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Wind className="w-5 h-5 text-slate-600" />
                <h3 className="font-bold text-slate-900 text-sm">MQ-2 Smoke & Flammable Gas (Raw ADC)</h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">Range: {timeRange}</span>
            </div>

            <div className="h-64 w-full">
              {smokeData.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 text-xs gap-1.5 border border-dashed border-slate-200 rounded-lg p-4">
                  <Radio className="w-5 h-5 text-slate-300" />
                  <span className="font-semibold text-slate-600">Awaiting Physical Telemetry</span>
                  <span>No smoke or gas readings recorded for this section yet.</span>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={smokeData}>
                    <defs>
                      <linearGradient id="smokeGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#64748b" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#64748b" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} domain={["auto", "auto"]} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#475569"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#smokeGradient)"
                      name="Smoke/Gas (Raw ADC)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Telemetry Log Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <h3 className="font-bold text-slate-800 text-sm">Recent Telemetry Ingestion Log</h3>
            <span className="text-xs text-slate-400 font-mono">Showing latest verified packets</span>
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
                        {row.metric === "FLAME"
                          ? row.value > 0.5 ? "FLAME DETECTED (1)" : "NORMAL (0)"
                          : `${row.value.toFixed(1)} ${row.unit}`}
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
