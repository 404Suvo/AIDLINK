"use client";

import React from "react";
import { HealthCase, HealthReport } from "@/types";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Pill,
  Printer,
  Share2,
  ShieldAlert,
  Stethoscope,
  X,
} from "lucide-react";

interface HealthReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  healthCase: HealthCase;
  report: HealthReport;
}

export function HealthReportModal({ isOpen, onClose, healthCase, report }: HealthReportModalProps) {
  if (!isOpen) return null;

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  async function handleShare() {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `PoultryCare Health Report: ${report.report_number}`,
          text: `PoultryCare Clinical Assessment: ${report.summary}`,
          url: window.location.href,
        });
      } catch {
        // Share cancelled or not supported
      }
    } else {
      // Fallback copy link
      navigator.clipboard?.writeText(window.location.href);
      alert("Report link copied to clipboard!");
    }
  }

  const isCritical = report.estimated_risk_level === "CRITICAL";
  const isHigh = report.estimated_risk_level === "HIGH";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 max-h-[90vh] flex flex-col">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-base tracking-tight">Structured Veterinary Health Report</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition text-xs flex items-center gap-1.5"
              title="Print / Save PDF"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">Print / PDF</span>
            </button>
            <button
              onClick={handleShare}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition text-xs flex items-center gap-1.5"
              title="Share Report"
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Report Body */}
        <div id="printable-report" className="p-6 sm:p-8 overflow-y-auto space-y-6 text-slate-800">
          {/* Clinic Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-slate-200 gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black text-slate-900 tracking-tight">PoultryCare</span>
                <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Avian Clinical Decision Support
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Official Clinical Field Triage & Veterinary Guidance File
              </p>
            </div>
            <div className="text-left sm:text-right text-xs">
              <div className="font-mono font-bold text-slate-900 text-sm">{report.report_number}</div>
              <div className="text-slate-500">Case Ref: {healthCase.case_number}</div>
              <div className="text-slate-400 mt-0.5">
                {new Date(report.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </div>
            </div>
          </div>

          {/* Case Metadata Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-400 uppercase tracking-wider block font-semibold text-[10px]">Case Title</span>
              <span className="font-bold text-slate-800 truncate block">{healthCase.title}</span>
            </div>
            <div>
              <span className="text-slate-400 uppercase tracking-wider block font-semibold text-[10px]">Case Status</span>
              <span className="font-bold text-emerald-700">{healthCase.status}</span>
            </div>
            <div>
              <span className="text-slate-400 uppercase tracking-wider block font-semibold text-[10px]">Triage Risk</span>
              <span className={`font-bold ${isCritical ? "text-rose-600" : isHigh ? "text-amber-600" : "text-blue-600"}`}>
                {report.estimated_risk_level}
              </span>
            </div>
            <div>
              <span className="text-slate-400 uppercase tracking-wider block font-semibold text-[10px]">Target Unit</span>
              <span className="font-bold text-slate-800">
                {healthCase.farm_id ? "Assigned Farm Unit" : "General Flock"}
              </span>
            </div>
          </div>

          {/* Clinical Summary */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-slate-600" />
              Executive Clinical Summary
            </h4>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm leading-relaxed text-slate-700">
              {report.summary}
            </div>
          </div>

          {/* Suspected Pathologies with Confidence Meter */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-emerald-600" />
              Primary Pathological Evaluation
            </h4>
            <div className="space-y-3">
              {report.suspected_diseases.map((d, idx) => (
                <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-slate-900 text-base">{d.name}</span>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {Math.round(d.probability * 100)}% Confidence
                    </span>
                  </div>
                  {/* Progress Bar */}
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mb-2">
                    <div
                      className="bg-emerald-600 h-2 rounded-full transition-all"
                      style={{ width: `${Math.round(d.probability * 100)}%` }}
                    />
                  </div>
                  {d.rationale && <p className="text-xs text-slate-600">{d.rationale}</p>}
                </div>
              ))}
            </div>
          </div>

          {/* Clinical Observations & Differentials */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <h5 className="font-bold text-xs uppercase tracking-wider text-slate-600 mb-2">
                Observed Visual Findings & Symptoms
              </h5>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {report.clinical_observations.map((obs, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{obs}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <h5 className="font-bold text-xs uppercase tracking-wider text-slate-600 mb-2">
                Differential Considerations
              </h5>
              <div className="flex flex-wrap gap-1.5">
                {report.differential_diagnoses.map((diff, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 shadow-2xs"
                  >
                    {diff}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Immediate First-Line Biosecurity Actions */}
          <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 mb-3 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-700" />
              Immediate Biosecurity Actions (First 2-4 Hours)
            </h4>
            <div className="space-y-2">
              {report.immediate_actions.map((act, i) => (
                <div key={i} className="flex items-start gap-2.5 text-xs font-medium text-amber-950">
                  <span className="flex items-center justify-center w-5 h-5 rounded-full bg-amber-200 text-amber-900 font-bold shrink-0 text-[10px]">
                    {i + 1}
                  </span>
                  <span className="mt-0.5">{act}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Affordable Treatments & Supportive Care Plan */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <Pill className="w-4 h-4 text-forest-700" />
              Veterinarian-Reviewed Affordable Care Plan
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {report.affordable_treatments.map((tr, i) => (
                <div key={i} className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-xs text-slate-900">{tr.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {tr.cost_tier}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    <span className="font-semibold text-slate-700">Dosage: </span>
                    {tr.dosage}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    <span className="font-medium text-slate-500">Source: </span>
                    {tr.availability}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Antibiotic Stewardship Warning */}
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-800">
              <div className="font-bold text-rose-900 uppercase tracking-wider mb-0.5 text-[11px]">
                Strict Antibiotic Stewardship Notice
              </div>
              <p>{report.antibiotic_stewardship_warning}</p>
            </div>
          </div>

          {/* When to Call a Physical Vet */}
          <div className="p-4 rounded-xl bg-slate-900 text-white flex items-start gap-3">
            <Stethoscope className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <div className="font-bold text-emerald-400 uppercase tracking-wider mb-0.5 text-[11px]">
                Emergency Veterinary Referral Criteria
              </div>
              <p className="text-slate-300">{report.veterinary_referral_criteria}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
