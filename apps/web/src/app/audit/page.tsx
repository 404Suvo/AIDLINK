"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { apiRequest } from "@/lib/api";
import { FileText, Shield, Terminal } from "lucide-react";

export default function AuditPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadAuditLogs();
  }, []);

  async function loadAuditLogs() {
    try {
      const data = await apiRequest<any[]>("/audit/");
      setLogs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileText className="w-6 h-6 text-forest-700" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Security & Operational Audit Trail</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Append-only chronological audit log of security events, administrative changes, and critical supply adjustments.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Timestamp (UTC)</th>
                <th className="px-5 py-3 font-semibold">Actor / User</th>
                <th className="px-5 py-3 font-semibold">Action</th>
                <th className="px-5 py-3 font-semibold">Resource Target</th>
                <th className="px-5 py-3 font-semibold">Action Details</th>
                <th className="px-5 py-3 font-semibold">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                    No audit records recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-slate-500 text-[11px]">
                      {new Date(log.created_at).toISOString()}
                    </td>
                    <td className="px-5 py-3 font-bold text-slate-800">{log.user_name}</td>
                    <td className="px-5 py-3">
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600 font-medium">
                      {log.resource_type}: {log.resource_id}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{log.details || "—"}</td>
                    <td className="px-5 py-3 font-mono text-slate-400">{log.ip_address || "127.0.0.1"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
