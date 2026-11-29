import React from "react";
import { AlertSeverity, DeviceConnectionStatus, TelemetrySource } from "@/types";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "info" | "neutral" | "physical" | "simulated";
  className?: string;
}

export function Badge({ children, variant = "default", className = "" }: BadgeProps) {
  const variantStyles = {
    default: "bg-slate-100 text-slate-800 border-slate-200",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warning: "bg-amber-50 text-amber-700 border-amber-200",
    danger: "bg-rose-50 text-rose-700 border-rose-200",
    info: "bg-blue-50 text-blue-700 border-blue-200",
    neutral: "bg-gray-100 text-gray-700 border-gray-200",
    physical: "bg-emerald-600 text-white font-semibold border-emerald-700 tracking-wide",
    simulated: "bg-cyan-500 text-white font-semibold border-cyan-600 tracking-wide",
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs border font-medium ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function SourceBadge({ source }: { source: TelemetrySource | string }) {
  if (source === "PHYSICAL") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-bold bg-emerald-600 text-white border border-emerald-700 shadow-sm">
        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
        LIVE HARDWARE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-cyan-600 text-white border border-cyan-700 shadow-sm">
      <span className="w-1.5 h-1.5 rounded-full bg-cyan-200" />
      SIMULATED DEMO
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: AlertSeverity | string }) {
  if (severity === "CRITICAL") {
    return <Badge variant="danger">CRITICAL</Badge>;
  }
  if (severity === "WARNING") {
    return <Badge variant="warning">WARNING</Badge>;
  }
  return <Badge variant="success">NORMAL</Badge>;
}

export function DeviceStatusBadge({ status }: { status: DeviceConnectionStatus | string }) {
  if (status === "ONLINE") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        ONLINE
      </span>
    );
  }
  if (status === "AWAITING_FIRST_READING") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
        <span className="w-2 h-2 rounded-full bg-amber-400" />
        Awaiting First Reading
      </span>
    );
  }
  if (status === "DISABLED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
        DISABLED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
      <span className="w-2 h-2 rounded-full bg-rose-500" />
      OFFLINE
    </span>
  );
}
