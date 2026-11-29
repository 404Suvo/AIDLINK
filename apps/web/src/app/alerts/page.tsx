"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Modal } from "@/components/ui/Modal";
import { SeverityBadge, SourceBadge } from "@/components/ui/Badge";
import { apiRequest } from "@/lib/api";
import { useWebSocket } from "@/lib/use-websocket";
import { Alert, AlertStatus, AlertSeverity, TelemetrySource } from "@/types";
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  Eye,
  Filter,
  History,
  Info,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const { isConnected } = useWebSocket((msg) => {
    if (msg.type === "ALERT_TRIGGERED") {
      loadAlerts();
    }
  });

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");

  // Action modals
  const [isAckModalOpen, setIsAckModalOpen] = useState(false);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [actionNotes, setActionNotes] = useState("");
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);

  useEffect(() => {
    loadAlerts();
    const interval = setInterval(loadAlerts, 5000);
    return () => clearInterval(interval);
  }, [statusFilter, severityFilter, sourceFilter]);

  async function loadAlerts() {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.append("status_filter", statusFilter);
      if (severityFilter !== "ALL") params.append("severity_filter", severityFilter);
      if (sourceFilter !== "ALL") params.append("source_filter", sourceFilter);

      const data = await apiRequest<Alert[]>(`/alerts/?${params.toString()}`);
      setAlerts(data);
      if (selectedAlert) {
        const updated = data.find((a) => a.id === selectedAlert.id);
        if (updated) setSelectedAlert(updated);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleAcknowledge(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAlert) return;
    setIsActionSubmitting(true);
    try {
      await apiRequest(`/alerts/${selectedAlert.id}/acknowledge`, {
        method: "POST",
        body: JSON.stringify({ notes: actionNotes }),
      });
      setIsAckModalOpen(false);
      setActionNotes("");
      await loadAlerts();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsActionSubmitting(false);
    }
  }

  async function handleResolve(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAlert) return;
    setIsActionSubmitting(true);
    try {
      await apiRequest(`/alerts/${selectedAlert.id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ notes: actionNotes }),
      });
      setIsResolveModalOpen(false);
      setActionNotes("");
      await loadAlerts();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsActionSubmitting(false);
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-6 h-6 text-amber-500" />
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Closed-Loop Alerts Console</h1>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Active environmental threshold alerts, acknowledgement workflow, and immutable event audit timeline.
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
              {isConnected ? "Live Alert Monitor" : "Connecting..."}
            </span>
          </div>
        </div>

        {/* Demo Values Notice */}
        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">DEMO VALUES NOTICE:</span> Seeded thresholds in PoultryCare are illustrative
            demonstration values, NOT veterinary or poultry recommendations. Environmental tolerances vary by bird breed, age,
            and ventilation. Configure appropriate company thresholds in Threshold Config.
          </div>
        </div>

        {/* Filters Bar */}
        <div className="flex flex-wrap items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-sm text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-600 uppercase tracking-wider mr-2">
            <Filter className="w-3.5 h-3.5" />
            Filters:
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open Only</option>
              <option value="ACKNOWLEDGED">Acknowledged</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium">Severity:</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical Only</option>
              <option value="WARNING">Warning Only</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium">Source:</span>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Sources</option>
              <option value="PHYSICAL">Physical Only</option>
              <option value="SIMULATED">Simulated Only</option>
            </select>
          </div>
        </div>

        {/* Alerts List & Detail Split */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Alerts Table (Left 2 Columns) */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
              <h2 className="font-bold text-slate-800 text-sm">Alert Queue ({alerts.length})</h2>
              <span className="text-xs text-slate-500">Live Polling Active (5s)</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Severity</th>
                    <th className="px-4 py-3 font-semibold">Metric</th>
                    <th className="px-4 py-3 font-semibold">Value</th>
                    <th className="px-4 py-3 font-semibold">Source</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Last Updated</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                        No alerts match the selected filter criteria.
                      </td>
                    </tr>
                  ) : (
                    alerts.map((al) => (
                      <tr
                        key={al.id}
                        onClick={() => setSelectedAlert(al)}
                        className={`cursor-pointer transition-colors ${
                          selectedAlert?.id === al.id ? "bg-forest-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <SeverityBadge severity={al.severity} />
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{al.metric}</td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {al.current_value.toFixed(1)} {al.unit}
                        </td>
                        <td className="px-4 py-3">
                          <SourceBadge source={al.source} />
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                              al.status === "OPEN"
                                ? "bg-amber-100 text-amber-800"
                                : al.status === "ACKNOWLEDGED"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {al.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-mono text-[11px]">
                          {new Date(al.last_triggered_at).toLocaleTimeString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAlert(al);
                            }}
                            className="p-1 rounded text-slate-400 hover:text-slate-700"
                            title="Inspect Timeline"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Alert Detail & Event Timeline (Right 1 Column) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
            {selectedAlert ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Alert Event Timeline</h3>
                    <p className="text-[11px] text-slate-400 font-mono">ID: {selectedAlert.id.slice(0, 8)}...</p>
                  </div>
                  <SeverityBadge severity={selectedAlert.severity} />
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Metric Condition:</span>
                    <span className="font-bold text-slate-800">{selectedAlert.metric}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Current Reading:</span>
                    <span className="font-bold text-slate-900">
                      {selectedAlert.current_value.toFixed(1)} {selectedAlert.unit}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Trigger Value:</span>
                    <span className="font-mono text-slate-700">
                      {selectedAlert.trigger_value.toFixed(1)} {selectedAlert.unit}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Origin Pipeline:</span>
                    <SourceBadge source={selectedAlert.source} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Triggered At:</span>
                    <span className="text-slate-600 font-mono text-[11px]">
                      {new Date(selectedAlert.triggered_at).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 flex items-center gap-2">
                  {selectedAlert.status === "OPEN" && (
                    <button
                      onClick={() => setIsAckModalOpen(true)}
                      className="flex-1 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Acknowledge
                    </button>
                  )}
                  {selectedAlert.status !== "RESOLVED" && (
                    <button
                      onClick={() => setIsResolveModalOpen(true)}
                      className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Resolve Alert
                    </button>
                  )}
                </div>

                {/* Append-only Event History Timeline */}
                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-slate-500" />
                    Audit Event History ({selectedAlert.events?.length || 0})
                  </h4>

                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {selectedAlert.events?.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No transition events recorded.</p>
                    ) : (
                      selectedAlert.events.map((ev) => (
                        <div key={ev.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800 text-[11px]">{ev.event_type}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="text-slate-600 text-[11px]">{ev.details || "State transition logged."}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-slate-400 text-xs">
                Select an alert from the table to inspect details, lifecycle history, and take action.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Acknowledge Modal */}
      <Modal isOpen={isAckModalOpen} onClose={() => setIsAckModalOpen(false)} title="Acknowledge Operational Alert">
        <form onSubmit={handleAcknowledge} className="space-y-4 text-sm">
          <p className="text-xs text-slate-600">
            Acknowledging indicates an operator is currently investigating the environmental anomaly.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Operator Notes (Optional)</label>
            <textarea
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              placeholder="e.g. Inspecting ventilation fan #2 in Broiler Shed Alpha..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              rows={3}
            />
          </div>
          <button
            type="submit"
            disabled={isActionSubmitting}
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
          >
            {isActionSubmitting ? "Submitting..." : "Confirm Acknowledgement"}
          </button>
        </form>
      </Modal>

      {/* Resolve Modal */}
      <Modal isOpen={isResolveModalOpen} onClose={() => setIsResolveModalOpen(false)} title="Formally Resolve Alert">
        <form onSubmit={handleResolve} className="space-y-4 text-sm">
          <p className="text-xs text-slate-600">
            Resolving closes the alert ticket. Per PoultryCare rules, an alert is never auto-resolved simply because
            telemetry returns to normal; an authorized operator must confirm resolution.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Resolution Summary</label>
            <textarea
              required
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              placeholder="e.g. Activated foggers; shed temperature stabilized back to 28°C."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              rows={3}
            />
          </div>
          <button
            type="submit"
            disabled={isActionSubmitting}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
          >
            {isActionSubmitting ? "Submitting..." : "Confirm Alert Resolution"}
          </button>
        </form>
      </Modal>
    </AppLayout>
  );
}
