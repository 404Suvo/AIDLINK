"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppLayout } from "@/components/layout/AppLayout";
import { DeviceStatusBadge, SeverityBadge, SourceBadge } from "@/components/ui/Badge";
import { apiRequest } from "@/lib/api";
import { useWebSocket } from "@/lib/use-websocket";
import { Alert, Device, Farm, Flock, LatestTelemetryOverview } from "@/types";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  Camera,
  Cpu,
  Droplets,
  Package,
  Stethoscope,
  Thermometer,
  TrendingUp,
} from "lucide-react";

export default function DashboardPage() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [flocks, setFlocks] = useState<Flock[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [telemetry, setTelemetry] = useState<LatestTelemetryOverview[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const { isConnected } = useWebSocket((msg) => {
    if (
      msg.type === "PHYSICAL_TELEMETRY_RECEIVED" ||
      msg.type === "DEVICE_STATUS_CHANGED" ||
      msg.type === "DEVICE_COMMAND_ACKNOWLEDGED" ||
      msg.type === "ALERT_TRIGGERED"
    ) {
      loadDashboardData();
    }
  });

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 8000);
    return () => clearInterval(interval);
  }, []);

  async function loadDashboardData() {
    try {
      const [fData, flData, dData, aData, tData] = await Promise.all([
        apiRequest<Farm[]>("/farms/"),
        apiRequest<Flock[]>("/farms/flocks/all"),
        apiRequest<Device[]>("/devices/"),
        apiRequest<Alert[]>("/alerts/"),
        apiRequest<LatestTelemetryOverview[]>("/telemetry/latest"),
      ]);
      setFarms(fData);
      setFlocks(flData);
      setDevices(dData);
      setAlerts(aData);
      setTelemetry(tData);
    } catch (err) {
      console.error("Dashboard data load error:", err);
    } finally {
      setIsLoading(false);
    }
  }

  const activeAlerts = alerts.filter((a) => a.status !== "RESOLVED");
  const criticalAlerts = activeAlerts.filter((a) => a.severity === "CRITICAL");
  const onlineDevices = devices.filter((d) => d.connection_status === "ONLINE");
  const totalBirds = flocks.reduce((acc, f) => acc + (f.bird_count || 0), 0);

  return (
    <AppLayout>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Main Operations Dashboard</h1>
            <p className="text-sm text-slate-500 mt-1">
              Real-time bird telemetry, IoT device connectivity, and environmental health monitoring.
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
              {isConnected ? "Live WebSocket" : "Connecting..."}
            </span>
            <Link
              href="/health"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Stethoscope className="w-4 h-4" />
              AI Health
            </Link>
            <Link
              href="/monitoring"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-600 hover:bg-forest-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Activity className="w-4 h-4" />
              Live Telemetry
            </Link>
            <Link
              href="/devices"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Cpu className="w-4 h-4" />
              Hardware Devices
            </Link>
          </div>
        </div>

        {/* Mobile-First AI Health Assistant Quick Banner */}
        <div className="bg-gradient-to-r from-emerald-800 to-forest-900 rounded-2xl p-5 sm:p-6 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0 text-emerald-300">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/30 text-emerald-200 border border-emerald-400/30">
                  Mobile Camera Triage
                </span>
                <span className="text-xs text-emerald-200/80">Gemini 4 Multimodal</span>
              </div>
              <h2 className="text-lg font-bold mt-1 tracking-tight">PoultryCare AI Avian Health Assistant</h2>
              <p className="text-xs sm:text-sm text-emerald-100/90 mt-0.5 max-w-2xl">
                Point your smartphone camera at abnormal droppings, swollen eyes, or depressed posture to get instant clinical differential diagnosis and affordable treatment guidance.
              </p>
            </div>
          </div>
          <Link
            href="/health"
            className="w-full md:w-auto px-5 py-2.5 rounded-xl bg-white text-emerald-950 font-bold text-xs sm:text-sm shadow-md hover:bg-emerald-50 transition flex items-center justify-center gap-2 shrink-0"
          >
            <Stethoscope className="w-4 h-4 text-emerald-700" />
            <span>Launch Camera Triage</span>
            <ArrowRight className="w-4 h-4 text-emerald-700" />
          </Link>
        </div>

        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Active Flocks */}
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Active Birds / Flocks</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{totalBirds.toLocaleString()}</p>
              <p className="text-xs text-forest-700 font-medium mt-1">
                {flocks.length} Active Batches across {farms.length} Farms
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-forest-50 text-forest-600 flex items-center justify-center">
              <Boxes className="w-6 h-6" />
            </div>
          </div>

          {/* IoT Devices Online */}
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">IoT Devices</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {onlineDevices.length} <span className="text-sm font-normal text-slate-500">/ {devices.length}</span>
              </p>
              <p className="text-xs text-emerald-600 font-medium mt-1">
                {devices.filter((d) => d.connection_status === "AWAITING_FIRST_READING").length} Awaiting Verification
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Cpu className="w-6 h-6" />
            </div>
          </div>

          {/* Active Alerts */}
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Active Alerts</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{activeAlerts.length}</p>
              <p className={`text-xs font-medium mt-1 ${criticalAlerts.length > 0 ? "text-rose-600 font-bold" : "text-amber-600"}`}>
                {criticalAlerts.length} Critical Condition Alerts
              </p>
            </div>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${criticalAlerts.length > 0 ? "bg-rose-50 text-rose-600 animate-pulse" : "bg-amber-50 text-amber-600"}`}>
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>

          {/* Inventory Health */}
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Supply Traceability</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">Reconciled</p>
              <p className="text-xs text-slate-500 font-medium mt-1">Immutable stock ledger active</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Package className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Environmental Telemetry Sections */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
            <div>
              <h2 className="text-base font-bold text-slate-900">Current Environmental Status by Section</h2>
              <p className="text-xs text-slate-500">
                Real-time telemetry streaming from physical ESP32 hardware devices.
              </p>
            </div>
            <Link
              href="/monitoring"
              className="text-xs font-semibold text-forest-700 hover:text-forest-800 flex items-center gap-1"
            >
              Detailed Analytics <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {telemetry.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm">
                No sections configured yet. Navigate to Farm Management to add sheds and sections.
              </div>
            ) : (
              telemetry.map((sec) => (
                <div key={sec.section_id} className="p-5 hover:bg-slate-50/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{sec.section_name}</span>
                      <span className="text-xs text-slate-400">({sec.farm_name} • {sec.shed_name})</span>
                      {sec.has_physical_data ? (
                        <SourceBadge source="PHYSICAL" />
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                          AWAITING HARDWARE DATA
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Mapped Device: <span className="font-mono">{sec.active_device_id || "None"}</span> • Last Updated:{" "}
                      {sec.last_reading_at ? new Date(sec.last_reading_at).toLocaleTimeString() : "No readings recorded"}
                    </div>
                  </div>

                  {/* Sensor Gauges */}
                  <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
                        <Thermometer className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Temperature</div>
                        <div className="text-sm font-bold text-slate-800">
                          {sec.temperature_c !== undefined && sec.temperature_c !== null ? `${sec.temperature_c.toFixed(1)} °C` : "—"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Droplets className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Humidity</div>
                        <div className="text-sm font-bold text-slate-800">
                          {sec.humidity_pct !== undefined && sec.humidity_pct !== null ? `${sec.humidity_pct.toFixed(1)} % RH` : "—"}
                        </div>
                      </div>
                    </div>

                    {sec.light_lux !== undefined && sec.light_lux !== null && (
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-lg bg-yellow-50 text-yellow-600 flex items-center justify-center">
                          <Activity className="w-5 h-5 text-amber-500" />
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 font-medium">Ambient Light</div>
                          <div className="text-sm font-bold text-slate-800">{sec.light_lux.toFixed(0)} lux</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Active Alerts Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <h2 className="text-base font-bold text-slate-900">Active Threshold Alerts ({activeAlerts.length})</h2>
            </div>
            <Link
              href="/alerts"
              className="text-xs font-semibold text-forest-700 hover:text-forest-800 flex items-center gap-1"
            >
              Open Alert Console <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Severity</th>
                  <th className="px-5 py-3 font-semibold">Metric</th>
                  <th className="px-5 py-3 font-semibold">Reading</th>
                  <th className="px-5 py-3 font-semibold">Source</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Triggered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeAlerts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-400 text-sm">
                      All environmental parameters within configured normal thresholds. No open alerts.
                    </td>
                  </tr>
                ) : (
                  activeAlerts.slice(0, 5).map((al) => (
                    <tr key={al.id} className="hover:bg-slate-50/60 transition">
                      <td className="px-5 py-3.5">
                        <SeverityBadge severity={al.severity} />
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">{al.metric}</td>
                      <td className="px-5 py-3.5 font-bold text-slate-800">
                        {al.current_value.toFixed(1)} {al.unit}
                      </td>
                      <td className="px-5 py-3.5">
                        <SourceBadge source={al.source} />
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="text-xs px-2 py-0.5 rounded font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          {al.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {new Date(al.last_triggered_at).toLocaleString()}
                      </td>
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
