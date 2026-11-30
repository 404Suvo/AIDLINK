"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Modal } from "@/components/ui/Modal";
import { DeviceStatusBadge, SourceBadge } from "@/components/ui/Badge";
import { apiRequest } from "@/lib/api";
import { useWebSocket } from "@/lib/use-websocket";
import { Device, DeviceCommand, Farm } from "@/types";
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle,
  Clock,
  Command,
  Copy,
  Cpu,
  Info,
  Layers,
  MessageSquare,
  Monitor,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Sliders,
  Terminal,
  Volume2,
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

  // Hardware Command & Control Modal
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [isCommandModalOpen, setIsCommandModalOpen] = useState(false);
  const [commandHistory, setCommandHistory] = useState<DeviceCommand[]>([]);
  const [commandStatusMsg, setCommandStatusMsg] = useState<string | null>(null);
  const [isSendingCommand, setIsSendingCommand] = useState(false);

  // Custom LCD Message state
  const [lcdLine1, setLcdLine1] = useState("PoultryCare");
  const [lcdLine2, setLcdLine2] = useState("Farm Alert");
  const [lcdDuration, setLcdDuration] = useState("10");

  // Telemetry Interval state
  const [reportInterval, setReportInterval] = useState("5");

  // WebSocket real-time updates for device status and command acks
  useWebSocket((msg) => {
    if (msg.type === "DEVICE_AVAILABILITY_CHANGED" || msg.type === "PHYSICAL_TELEMETRY_RECEIVED") {
      loadDevicesAndFarms();
    }
    if (msg.type === "DEVICE_COMMAND_ACKNOWLEDGED") {
      if (selectedDevice && selectedDevice.device_id === msg.device_id) {
        loadCommandHistory(selectedDevice.device_id);
      }
    }
  });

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

  async function loadCommandHistory(deviceId: string) {
    try {
      const history = await apiRequest<DeviceCommand[]>(`/devices/${deviceId}/commands`);
      setCommandHistory(history);
    } catch (err) {
      console.error("Failed to load command history:", err);
    }
  }

  function openControlModal(dev: Device) {
    setSelectedDevice(dev);
    setCommandStatusMsg(null);
    setIsCommandModalOpen(true);
    loadCommandHistory(dev.device_id);
  }

  async function sendCommand(commandType: string, payload: any = null) {
    if (!selectedDevice) return;
    setIsSendingCommand(true);
    setCommandStatusMsg(null);
    try {
      await apiRequest(`/devices/${selectedDevice.device_id}/commands`, {
        method: "POST",
        body: JSON.stringify({
          command_type: commandType,
          payload: payload,
        }),
      });
      setCommandStatusMsg(`Command '${commandType}' successfully dispatched via MQTT!`);
      await loadCommandHistory(selectedDevice.device_id);
    } catch (err: any) {
      setCommandStatusMsg(`Error: ${err.message}`);
    } finally {
      setIsSendingCommand(false);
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
              ESP32 DevKit V1 physical microcontrollers, section mapping, two-way hardware commands, and MQTT telemetry ingress.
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
                Physical Hardware Verification Gate & Two-Way Control
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Physical integration is strictly marked unverified until genuine telemetry from a registered ESP32 is received.
                Authorized users can dispatch remote buzzer, LCD, and telemetry rate commands via MQTT QoS 1.
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-400 font-mono shrink-0 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700">
            Broker: 1883 • QoS 1 • LWT Enabled
          </div>
        </div>

        {/* Devices Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm">Registered Microcontrollers ({devices.length})</h2>
          </div>

          <div className="overflow-x-auto">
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
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devices.map((dev) => {
                  const isVerified = dev.total_readings_count > 0 && dev.last_seen_at !== null;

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
                            AWAITING READING
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-slate-800 font-mono">
                        {dev.total_readings_count.toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 font-mono text-[11px]">
                        {dev.last_seen_at ? new Date(dev.last_seen_at).toLocaleTimeString() : "Never"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => openControlModal(dev)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-forest-50 hover:text-forest-700 text-slate-700 text-xs font-semibold border border-slate-200 transition inline-flex items-center gap-1.5"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Control</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* MQTT Integration & Contract Specification Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-forest-700" />
            <h3 className="font-bold text-slate-900 text-sm">MQTT Multi-Sensor Telemetry & Command Protocol</h3>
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

              <div className="font-bold text-slate-800 pt-2">Two-Way Command Topics:</div>
              <div className="p-2 rounded bg-slate-900 text-slate-200 font-mono text-[10px] space-y-1">
                <div>Command: <span className="text-amber-400">poultrycare/v1/devices/&#123;id&#125;/commands</span></div>
                <div>Ack: <span className="text-emerald-400">poultrycare/v1/devices/&#123;id&#125;/command-ack</span></div>
                <div>LWT: <span className="text-blue-400">poultrycare/v1/devices/&#123;id&#125;/availability</span></div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800">Integrated Multi-Sensor JSON Contract:</div>
              <pre className="p-2.5 rounded bg-slate-900 text-slate-200 font-mono text-[10px] overflow-x-auto max-h-40">
{`{
  "schema_version": 1,
  "device_id": "esp32-devkit-001",
  "sequence": 42,
  "captured_at": "2026-11-30T12:30:00Z",
  "temperature_c": 29.4,
  "humidity_pct": 64.2,
  "soil_moisture_raw": 1840,
  "soil_moisture_pct": 45.2,
  "light_lux": 320.0,
  "smoke_raw": 1250,
  "flame_detected": false,
  "buzzer_state": false,
  "sensor_status": {
    "dht22": "OK", "soil": "OK",
    "mq2": "OK", "bh1750": "OK", "flame": "OK"
  }
}`}
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* Two-Way Hardware Command & Control Modal */}
      {selectedDevice && (
        <Modal
          isOpen={isCommandModalOpen}
          onClose={() => setIsCommandModalOpen(false)}
          title={`Two-Way Hardware Control — ${selectedDevice.device_id}`}
        >
          <div className="space-y-5 text-xs text-slate-700">
            {commandStatusMsg && (
              <div className={`p-3 rounded-lg font-semibold text-xs ${
                commandStatusMsg.startsWith("Error") ? "bg-rose-50 text-rose-800 border border-rose-200" : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}>
                {commandStatusMsg}
              </div>
            )}

            {/* Quick Actions Grid */}
            <div>
              <h4 className="font-bold uppercase tracking-wider text-slate-600 mb-2">Buzzer Audio Controls (GPIO25)</h4>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => sendCommand("BUZZER_BEEP")}
                  disabled={isSendingCommand}
                  className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800 transition flex items-center justify-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4 text-emerald-600" />
                  <span>Test Beep (1x)</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendCommand("BUZZER_ON")}
                  disabled={isSendingCommand}
                  className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold transition flex items-center justify-center gap-1.5"
                >
                  <Bell className="w-4 h-4" />
                  <span>Buzzer ON</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendCommand("BUZZER_OFF")}
                  disabled={isSendingCommand}
                  className="px-3 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 font-semibold text-slate-800 transition flex items-center justify-center gap-1.5"
                >
                  <BellOff className="w-4 h-4 text-slate-600" />
                  <span>Buzzer OFF</span>
                </button>
              </div>
            </div>

            {/* Custom 16x2 LCD Text Form */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <h4 className="font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-forest-700" />
                <span>Custom 16×2 LCD Message (I2C)</span>
              </h4>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Line 1 (Max 16 chars)</label>
                  <input
                    type="text"
                    maxLength={16}
                    value={lcdLine1}
                    onChange={(e) => setLcdLine1(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Line 2 (Max 16 chars)</label>
                  <input
                    type="text"
                    maxLength={16}
                    value={lcdLine2}
                    onChange={(e) => setLcdLine2(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">Duration:</span>
                  <select
                    value={lcdDuration}
                    onChange={(e) => setLcdDuration(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-300 text-xs"
                  >
                    <option value="5">5 seconds</option>
                    <option value="10">10 seconds</option>
                    <option value="30">30 seconds</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    sendCommand("DISPLAY_TEXT", {
                      line1: lcdLine1,
                      line2: lcdLine2,
                      duration_ms: parseInt(lcdDuration) * 1000,
                    })
                  }
                  disabled={isSendingCommand}
                  className="px-3 py-1.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold transition"
                >
                  Send to LCD
                </button>
              </div>
            </div>

            {/* Reporting Interval & System Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">Telemetry Rate:</span>
                <select
                  value={reportInterval}
                  onChange={(e) => {
                    setReportInterval(e.target.value);
                    sendCommand("SET_INTERVAL", { interval_sec: parseInt(e.target.value) });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  <option value="2">2 seconds (High freq)</option>
                  <option value="5">5 seconds (Standard)</option>
                  <option value="10">10 seconds</option>
                  <option value="30">30 seconds (Power saver)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (confirm("Send reboot signal to ESP32 microcontroller?")) {
                    sendCommand("RESTART");
                  }
                }}
                disabled={isSendingCommand}
                className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold transition flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reboot ESP32</span>
              </button>
            </div>

            {/* Command History Table */}
            <div className="pt-2">
              <h4 className="font-bold uppercase tracking-wider text-slate-600 mb-1.5">Recent Command Audit Log</h4>
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-1.5">Command ID</th>
                      <th className="px-3 py-1.5">Type</th>
                      <th className="px-3 py-1.5">Status</th>
                      <th className="px-3 py-1.5">Dispatched</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {commandHistory.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-3 text-center text-slate-400">
                          No commands dispatched to this device yet.
                        </td>
                      </tr>
                    ) : (
                      commandHistory.slice(0, 5).map((c) => (
                        <tr key={c.id}>
                          <td className="px-3 py-1.5">{c.command_id}</td>
                          <td className="px-3 py-1.5 font-bold text-slate-800">{c.command_type}</td>
                          <td className="px-3 py-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              c.execution_status === "EXECUTED"
                                ? "bg-emerald-100 text-emerald-800"
                                : c.execution_status === "SENT"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-700"
                            }`}>
                              {c.execution_status}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-slate-400">
                            {new Date(c.created_at).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Register Device Modal */}
      <Modal isOpen={isRegisterModalOpen} onClose={() => setIsRegisterModalOpen(false)} title="Register ESP32 Microcontroller">
        <form onSubmit={handleRegisterDevice} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Device ID (Unique Hardware Identifier)</label>
            <input
              type="text"
              required
              placeholder="e.g. esp32-devkit-001"
              value={newDeviceId}
              onChange={(e) => setNewDeviceId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs focus:ring-2 focus:ring-forest-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Device Label / Friendly Name</label>
            <input
              type="text"
              required
              placeholder="e.g. ESP32 Shed Alpha Sensor 01"
              value={newDeviceName}
              onChange={(e) => setNewDeviceName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-forest-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mapped Section (Hardware Location)</label>
            <select
              value={newDeviceSectionId}
              onChange={(e) => setNewDeviceSectionId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-forest-500 focus:outline-none"
            >
              <option value="">-- Leave Unmapped (Pauses Ingestion) --</option>
              {allSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsRegisterModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-forest-600 hover:bg-forest-700 text-white text-xs font-semibold shadow-sm transition"
            >
              Confirm Registration
            </button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
