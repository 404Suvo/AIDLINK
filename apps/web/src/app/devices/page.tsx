"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Modal } from "@/components/ui/Modal";
import { DeviceStatusBadge, SourceBadge } from "@/components/ui/Badge";
import { apiRequest } from "@/lib/api";
import { Device, Farm } from "@/types";
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Copy,
  Cpu,
  Info,
  Layers,
  Plus,
  Radio,
  RefreshCw,
  Terminal,
  Wifi,
} from "lucide-react";

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Register Device Modal
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [newDeviceId, setNewDeviceId] = useState("");
  const [newDeviceName, setNewDeviceName] = useState("");
  const [newDeviceSectionId, setNewDeviceSectionId] = useState("");
  const [copiedTopic, setCopiedTopic] = useState<string | null>(null);

  useEffect(() => {
    loadDevicesAndFarms();
  }, []);

  async function loadDevicesAndFarms() {
    try {
      const [dData, fData] = await Promise.all([
        apiRequest<Device[]>("/devices/"),
        apiRequest<Farm[]>("/farms/"),
      ]);
      setDevices(dData);
      setFarms(fData);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  // Flatten sections from farms for mapping dropdown
  const allSections: { id: string; label: string }[] = [];
  farms.forEach((f) => {
    f.sheds?.forEach((s) => {
      s.sections?.forEach((sec) => {
        allSections.push({
          id: sec.id,
          label: `${f.name} → ${s.name} → ${sec.name}`,
        });
      });
    });
  });

  async function handleRegisterDevice(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/devices/", {
        method: "POST",
        body: JSON.stringify({
          device_id: newDeviceId,
          name: newDeviceName,
          section_id: newDeviceSectionId || null,
          device_type: "ESP32_DEVKIT_V1_DHT22",
        }),
      });
      setIsRegisterModalOpen(false);
      setNewDeviceId("");
      setNewDeviceName("");
      setNewDeviceSectionId("");
      await loadDevicesAndFarms();
    } catch (err: any) {
      alert(err.message);
    }
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    setCopiedTopic(text);
    setTimeout(() => setCopiedTopic(null), 2000);
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="w-6 h-6 text-forest-700" />
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">IoT Hardware & Device Registry</h1>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              ESP32 DevKit V1 + DHT22 physical microcontrollers, section mapping, heartbeat monitoring, and MQTT ingress.
            </p>
          </div>
          <button
            onClick={() => setIsRegisterModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-600 hover:bg-forest-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Register ESP32 Device
          </button>
        </div>

        {/* Verification Status Banner */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-200 border border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Radio className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                Physical Hardware Verification Gate
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Physical integration is strictly marked unverified until genuine telemetry from a registered ESP32 is received.
                Seeded devices with zero telemetry display &quot;Awaiting first verified reading&quot;.
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-400 font-mono shrink-0 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700">
            Broker: localhost:1883 • QoS 1
          </div>
        </div>

        {/* Devices Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm">Registered Microcontrollers ({devices.length})</h2>
          </div>

          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Device ID</th>
                <th className="px-5 py-3 font-semibold">Name / Model</th>
                <th className="px-5 py-3 font-semibold">Mapped Location</th>
                <th className="px-5 py-3 font-semibold">Connection Status</th>
                <th className="px-5 py-3 font-semibold">Hardware Verification</th>
                <th className="px-5 py-3 font-semibold">Total Telemetry Packets</th>
                <th className="px-5 py-3 font-semibold">Last Heartbeat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devices.map((dev) => {
                const isVerified = dev.total_readings_count > 0 && dev.last_seen_at !== null;
                const topic = `poultrycare/v1/devices/${dev.device_id}/telemetry`;

                return (
                  <tr key={dev.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono font-bold text-slate-900">{dev.device_id}</td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-800">{dev.name}</div>
                      <div className="text-[11px] text-slate-400">{dev.device_type} (v{dev.firmware_version})</div>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-700">
                      {dev.section_id ? (
                        <span className="text-slate-800 font-semibold">Mapped to Section</span>
                      ) : (
                        <span className="text-amber-600 italic">Unmapped (Ingestion Paused)</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <DeviceStatusBadge status={dev.connection_status} />
                    </td>
                    <td className="px-5 py-3.5">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-700" />
                          VERIFIED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          UNVERIFIED
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-800 font-mono">
                      {dev.total_readings_count.toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 font-mono text-[11px]">
                      {dev.last_seen_at ? new Date(dev.last_seen_at).toLocaleTimeString() : "Never"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* MQTT Integration & Contract Specification Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-forest-700" />
            <h3 className="font-bold text-slate-900 text-sm">MQTT Integration Contract & Publishing Instructions</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800">Telemetry Ingress Topic Pattern:</div>
              <div className="flex items-center justify-between p-2 rounded bg-slate-900 text-emerald-400 font-mono text-[11px]">
                <span>poultrycare/v1/devices/&#123;device_id&#125;/telemetry</span>
                <button
                  onClick={() => copyToClipboard("poultrycare/v1/devices/esp32-devkit-001/telemetry")}
                  className="p-1 hover:text-white"
                  title="Copy Example"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-slate-500 text-[11px]">
                Broker host: <code className="bg-slate-200 px-1 py-0.5 rounded">localhost:1883</code> (internal: <code className="bg-slate-200 px-1 py-0.5 rounded">mqtt:1883</code>)
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800">Structured JSON Payload Contract:</div>
              <pre className="p-2.5 rounded bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto">
{`{
  "schema_version": 1,
  "device_id": "esp32-devkit-001",
  "sequence": 1,
  "temperature_c": 28.5,
  "humidity_pct": 62.0
}`}
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* Register Device Modal */}
      <Modal isOpen={isRegisterModalOpen} onClose={() => setIsRegisterModalOpen(false)} title="Register ESP32 Microcontroller">
        <form onSubmit={handleRegisterDevice} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Device ID (Unique Hardware Identifier)</label>
            <input
              type="text"
              required
              value={newDeviceId}
              onChange={(e) => setNewDeviceId(e.target.value)}
              placeholder="e.g. esp32-devkit-002"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Friendly Display Name</label>
            <input
              type="text"
              required
              value={newDeviceName}
              onChange={(e) => setNewDeviceName(e.target.value)}
              placeholder="e.g. Broiler Shed East Wing Sensor"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assign to Section</label>
            <select
              value={newDeviceSectionId}
              onChange={(e) => setNewDeviceSectionId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="">Unassigned (Map later)</option>
              {allSections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold text-xs"
          >
            Register Microcontroller
          </button>
        </form>
      </Modal>
    </AppLayout>
  );
}
