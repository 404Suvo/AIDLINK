"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { DeviceStatusBadge, SourceBadge } from "@/components/ui/Badge";
import { apiRequest } from "@/lib/api";
import { Device, LatestTelemetryOverview } from "@/types";
import {
  Activity,
  AlertCircle,
  Bell,
  Cpu,
  Droplets,
  Flame,
  Info,
  Radio,
  RefreshCw,
  Sparkles,
  Sun,
  Thermometer,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";

export default function ShowcasePage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [telemetry, setTelemetry] = useState<LatestTelemetryOverview[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Simulation controls state
  const [simTemp, setSimTemp] = useState(34.2);
  const [simHumidity, setSimHumidity] = useState(78.5);
  const [simLight, setSimLight] = useState(120.0);
  const [simSoil, setSimSoil] = useState(45.0);
  const [simSmoke, setSimSmoke] = useState(15.0);
  const [isInjecting, setIsInjecting] = useState(false);
  const [injectionMessage, setInjectionMessage] = useState<string | null>(null);

  // Virtual buzzer demo state
  const [isBuzzerActive, setIsBuzzerActive] = useState(false);
  const [buzzerMuted, setBuzzerMuted] = useState(false);

  useEffect(() => {
    loadShowcaseData();
  }, []);

  async function loadShowcaseData() {
    try {
      const [dData, tData] = await Promise.all([
        apiRequest<Device[]>("/devices/"),
        apiRequest<LatestTelemetryOverview[]>("/telemetry/latest"),
      ]);
      setDevices(dData);
      setTelemetry(tData);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  // Find physical device
  const physicalDevice = devices.find((d) => d.device_type === "ESP32_DEVKIT_V1_DHT22") || devices[0];
  const physicalSection = telemetry.find((t) => t.has_physical_data);
  const simulatedSection = telemetry.find((t) => !t.has_physical_data) || telemetry[0];

  async function handleInjectSimulation() {
    if (!simulatedSection) {
      alert("No target section found for simulation injection.");
      return;
    }
    setIsInjecting(true);
    setInjectionMessage(null);
    try {
      const res = await apiRequest("/simulation/inject", {
        method: "POST",
        body: JSON.stringify({
          farm_id: simulatedSection.farm_id,
          shed_id: simulatedSection.shed_id,
          section_id: simulatedSection.section_id,
          temperature_c: simTemp,
          humidity_pct: simHumidity,
          light_lux: simLight,
          soil_moisture_pct: simSoil,
          smoke_gas_ppm: simSmoke,
        }),
      });

      setInjectionMessage(
        `Injected ${res.injected_count} simulated readings with source = SIMULATED. Check Alerts and Monitoring.`
      );

      // Trigger virtual buzzer demo if temperature is high
      if (simTemp >= 32.0) {
        setIsBuzzerActive(true);
      }

      await loadShowcaseData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsInjecting(false);
    }
  }

  return (
    <AppLayout>
      <div className="space-y-8">
        {/* Header */}
        <div className="pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-cyan-600" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Sensor Showcase & Segregation</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Explicit architectural segregation between verified ESP32 physical hardware and simulated demonstration pipelines.
          </p>
        </div>

        {/* Split View Container */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* ================= LEFT PANEL: LIVE PHYSICAL HARDWARE ================= */}
          <div className="bg-white rounded-2xl border-2 border-emerald-500/40 shadow-md p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                    <Cpu className="w-6 h-6 text-emerald-700" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Physical Hardware Sensor</h2>
                    <p className="text-xs text-slate-500">ESP32 DevKit V1 + DHT22 Microcontroller</p>
                  </div>
                </div>
                <SourceBadge source="PHYSICAL" />
              </div>

              {/* Hardware Spec Box */}
              <div className="mt-5 p-4 rounded-xl bg-emerald-50/50 border border-emerald-100 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Board Architecture:</span>
                  <span className="font-semibold text-slate-800">ESP32 DevKit V1 (ESP-WROOM-32)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Environmental Sensor:</span>
                  <span className="font-semibold text-slate-800">Aosong DHT22 (Temp & Humidity)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Configured GPIO Pin:</span>
                  <span className="font-mono font-bold text-emerald-700">GPIO4 (Bench-test default)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Transport Protocol:</span>
                  <span className="font-mono text-slate-800">MQTT v3.1.1 (TCP 1883)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Topic:</span>
                  <span className="font-mono text-xs text-slate-800">
                    poultrycare/v1/devices/{physicalDevice?.device_id || "esp32-devkit-001"}/telemetry
                  </span>
                </div>
              </div>

              {/* Connection & Telemetry State */}
              <div className="mt-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Device Connection Status</span>
                  {physicalDevice ? (
                    <DeviceStatusBadge status={physicalDevice.connection_status} />
                  ) : (
                    <span className="text-xs text-slate-400">No device registered</span>
                  )}
                </div>

                {/* Physical Reading Values */}
                {physicalSection && physicalDevice && physicalDevice.connection_status === "ONLINE" ? (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Physical Temperature</div>
                      <div className="text-2xl font-bold text-slate-900 mt-1">
                        {physicalSection.temperature_c?.toFixed(1)} °C
                      </div>
                      <div className="text-[11px] text-emerald-600 font-medium mt-1">Verified Hardware Read</div>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Physical Humidity</div>
                      <div className="text-2xl font-bold text-slate-900 mt-1">
                        {physicalSection.humidity_pct?.toFixed(1)} % RH
                      </div>
                      <div className="text-[11px] text-emerald-600 font-medium mt-1">Verified Hardware Read</div>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
                    <Radio className="w-8 h-8 text-slate-400 mx-auto animate-pulse" />
                    <h4 className="text-sm font-semibold text-slate-700">Awaiting First Verified Hardware Reading</h4>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Physical temperature and humidity are displayed only after genuine MQTT telemetry from a registered
                      ESP32 board is accepted and verified by the backend. No hardcoded mock values are fabricated.
                    </p>
                    <div className="pt-2 text-[11px] text-slate-400">
                      Run <code className="bg-white px-2 py-0.5 rounded border">python scripts/test_mqtt_publisher.py</code> to verify pipeline.
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
              <Info className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Physical telemetry is automatically tagged with source = PHYSICAL on MQTT ingestion.</span>
            </div>
          </div>

          {/* ================= RIGHT PANEL: SIMULATED SENSORS ================= */}
          <div className="bg-white rounded-2xl border-2 border-cyan-500/40 shadow-md p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold">
                    <Sparkles className="w-6 h-6 text-cyan-700" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Simulated Sensor Demonstrations</h2>
                    <p className="text-xs text-slate-500">Software Demonstration & Planned Hardware</p>
                  </div>
                </div>
                <SourceBadge source="SIMULATED" />
              </div>

              {/* Strict Disclaimers */}
              <div className="mt-5 p-4 rounded-xl bg-cyan-50/50 border border-cyan-200 text-xs space-y-2">
                <div className="flex items-start gap-2 text-cyan-900 font-semibold">
                  <AlertCircle className="w-4 h-4 text-cyan-600 shrink-0 mt-0.5" />
                  <span>SIMULATED DEMO NOTICE:</span>
                </div>
                <p className="text-slate-600 text-[11px]">
                  Light intensity, soil moisture, and smoke/gas are demonstration indicators. The virtual buzzer is a
                  browser-side visual notification only and does not claim to actuate physical hardware or comply with
                  certified fire/safety alarm standards.
                </p>
              </div>

              {/* Virtual Buzzer Visual Indicator */}
              <div className="mt-5 p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                      isBuzzerActive
                        ? "bg-rose-600 text-white animate-bounce shadow-lg shadow-rose-500/50"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      Virtual Buzzer Alert:{" "}
                      <span className={isBuzzerActive ? "text-rose-600" : "text-slate-500"}>
                        {isBuzzerActive ? "TRIGGERED (Active)" : "QUIET (Normal)"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">Browser-side UI notification demo</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsBuzzerActive(!isBuzzerActive)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-white text-slate-700 font-medium"
                  >
                    {isBuzzerActive ? "Mute Buzzer" : "Test Buzzer"}
                  </button>
                </div>
              </div>

              {/* Simulator Controls & Injection Form */}
              <div className="mt-6 space-y-4">
                <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Demonstration Value Controls
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-slate-600 font-medium block mb-1">Simulated Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={simTemp}
                      onChange={(e) => setSimTemp(parseFloat(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium block mb-1">Simulated Humidity (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={simHumidity}
                      onChange={(e) => setSimHumidity(parseFloat(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium block mb-1">Light (lux)</label>
                    <input
                      type="number"
                      value={simLight}
                      onChange={(e) => setSimLight(parseFloat(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium block mb-1">Soil Moisture (%)</label>
                    <input
                      type="number"
                      value={simSoil}
                      onChange={(e) => setSimSoil(parseFloat(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium block mb-1">Smoke/Gas (ppm)</label>
                    <input
                      type="number"
                      value={simSmoke}
                      onChange={(e) => setSimSmoke(parseFloat(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <button
                  onClick={handleInjectSimulation}
                  disabled={isInjecting}
                  className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-xs transition flex items-center justify-center gap-2"
                >
                  {isInjecting ? "Injecting..." : "Inject Simulated Telemetry Spike"}
                </button>

                {injectionMessage && (
                  <div className="p-3 rounded-lg bg-emerald-50 text-emerald-800 text-xs border border-emerald-200">
                    {injectionMessage}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
              <Info className="w-4 h-4 text-cyan-600 shrink-0" />
              <span>Simulated telemetry is permanently stored with source = SIMULATED and labeled everywhere.</span>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
