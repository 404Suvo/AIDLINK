"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { apiRequest } from "@/lib/api";
import { ThresholdConfig } from "@/types";
import { AlertCircle, CheckCircle2, Info, Save, Sliders } from "lucide-react";

export default function ThresholdsPage() {
  const [configs, setConfigs] = useState<ThresholdConfig[]>([]);
  const [tempConfig, setTempConfig] = useState({
    critical_min: 18.0,
    warning_min: 22.0,
    warning_max: 32.0,
    critical_max: 36.0,
    unit: "°C",
    is_enabled: true,
  });
  const [humConfig, setHumConfig] = useState({
    critical_min: 30.0,
    warning_min: 45.0,
    warning_max: 75.0,
    critical_max: 85.0,
    unit: "% RH",
    is_enabled: true,
  });

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadThresholds();
  }, []);

  async function loadThresholds() {
    try {
      const data = await apiRequest<ThresholdConfig[]>("/alerts/thresholds");
      setConfigs(data);
      const t = data.find((c) => c.metric === "TEMPERATURE");
      if (t) {
        setTempConfig({
          critical_min: t.critical_min,
          warning_min: t.warning_min,
          warning_max: t.warning_max,
          critical_max: t.critical_max,
          unit: t.unit,
          is_enabled: t.is_enabled,
        });
      }
      const h = data.find((c) => c.metric === "HUMIDITY");
      if (h) {
        setHumConfig({
          critical_min: h.critical_min,
          warning_min: h.warning_min,
          warning_max: h.warning_max,
          critical_max: h.critical_max,
          unit: h.unit,
          is_enabled: h.is_enabled,
        });
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function handleSaveThresholds(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setMessage(null);
    setError(null);

    // Validate ordering
    if (
      !(
        tempConfig.critical_min <
        tempConfig.warning_min &&
        tempConfig.warning_min < tempConfig.warning_max &&
        tempConfig.warning_max < tempConfig.critical_max
      )
    ) {
      setError("Temperature boundaries must satisfy: Critical Low < Warning Low < Warning High < Critical High");
      setIsSaving(false);
      return;
    }

    if (
      !(
        humConfig.critical_min <
        humConfig.warning_min &&
        humConfig.warning_min < humConfig.warning_max &&
        humConfig.warning_max < humConfig.critical_max
      )
    ) {
      setError("Humidity boundaries must satisfy: Critical Low < Warning Low < Warning High < Critical High");
      setIsSaving(false);
      return;
    }

    try {
      await apiRequest("/alerts/thresholds", {
        method: "POST",
        body: JSON.stringify({
          metric: "TEMPERATURE",
          ...tempConfig,
          is_demo_value: false,
        }),
      });
      await apiRequest("/alerts/thresholds", {
        method: "POST",
        body: JSON.stringify({
          metric: "HUMIDITY",
          ...humConfig,
          is_demo_value: false,
        }),
      });

      setMessage("Custom environmental thresholds saved successfully! Active evaluator updated.");
      await loadThresholds();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6 max-w-4xl">
        <div className="pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Sliders className="w-6 h-6 text-forest-700" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Environmental Threshold Configuration</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Configure warning and critical environmental boundaries for automated closed-loop alerting.
          </p>
        </div>

        {/* Demo Values Warning */}
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">DEMO VALUES NOTICE:</span> Default thresholds are strictly illustrative demo values,
            NOT veterinary or farming recommendations. Always adjust values to suit your specific bird breed, age, and house design.
          </div>
        </div>

        {message && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {message}
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            {error}
          </div>
        )}

        <form onSubmit={handleSaveThresholds} className="space-y-6">
          {/* Temperature Config */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Temperature Limits (°C)</h3>
                <p className="text-xs text-slate-500">Normal operating comfort band with warning and critical fences.</p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={tempConfig.is_enabled}
                  onChange={(e) => setTempConfig({ ...tempConfig, is_enabled: e.target.checked })}
                  className="rounded text-forest-600 focus:ring-forest-500"
                />
                Enabled
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Critical Low (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={tempConfig.critical_min}
                  onChange={(e) => setTempConfig({ ...tempConfig, critical_min: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Warning Low (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={tempConfig.warning_min}
                  onChange={(e) => setTempConfig({ ...tempConfig, warning_min: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Warning High (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={tempConfig.warning_max}
                  onChange={(e) => setTempConfig({ ...tempConfig, warning_max: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Critical High (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={tempConfig.critical_max}
                  onChange={(e) => setTempConfig({ ...tempConfig, critical_max: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          {/* Humidity Config */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Relative Humidity Limits (% RH)</h3>
                <p className="text-xs text-slate-500">Ventilation and moisture threshold boundaries.</p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={humConfig.is_enabled}
                  onChange={(e) => setHumConfig({ ...humConfig, is_enabled: e.target.checked })}
                  className="rounded text-forest-600 focus:ring-forest-500"
                />
                Enabled
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Critical Low (%)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={humConfig.critical_min}
                  onChange={(e) => setHumConfig({ ...humConfig, critical_min: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Warning Low (%)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={humConfig.warning_min}
                  onChange={(e) => setHumConfig({ ...humConfig, warning_min: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Warning High (%)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={humConfig.warning_max}
                  onChange={(e) => setHumConfig({ ...humConfig, warning_max: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Critical High (%)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={humConfig.critical_max}
                  onChange={(e) => setHumConfig({ ...humConfig, critical_max: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold text-xs transition flex items-center gap-2 shadow-sm"
          >
            <Save className="w-4 h-4" />
            {isSaving ? "Saving Limits..." : "Save Configured Thresholds"}
          </button>
        </form>
      </div>
    </AppLayout>
  );
}
