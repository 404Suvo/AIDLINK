"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  HeartPulse,
  HelpCircle,
  Leaf,
  Pill,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Volume2,
  VolumeX,
} from "lucide-react";

interface AvianMessageRendererProps {
  messageText: string;
  isLatest: boolean;
  onQuickReply?: (replyText: string) => void;
  onOpenReport?: () => void;
  onSpeak?: () => void;
  isSpeaking?: boolean;
}

export function AvianMessageRenderer({
  messageText,
  isLatest,
  onQuickReply,
  onOpenReport,
  onSpeak,
  isSpeaking,
}: AvianMessageRendererProps) {
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  // Helper to parse sections from formatted veterinary prompt
  const sections = parseAvianResponse(messageText);

  return (
    <div className="space-y-3 text-slate-800">
      {/* Visual Pathology finding banner */}
      {sections.visualFinding && (
        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-xs flex items-start gap-2.5">
          <Eye className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold uppercase tracking-wider text-[10px] text-sky-700">
              Visual Pathology Image Inspection
            </div>
            <div className="leading-relaxed">{sections.visualFinding}</div>
          </div>
        </div>
      )}

      {/* Primary Clinical Diagnosis Banner */}
      {sections.diseaseName && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50/70 border border-emerald-200 space-y-2.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <Stethoscope className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                  Identified Avian Condition
                </span>
                <span className="text-sm font-bold text-slate-900">{sections.diseaseName}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {sections.severity && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                    sections.severity.includes("CRITICAL")
                      ? "bg-rose-100 text-rose-800 border border-rose-300"
                      : sections.severity.includes("HIGH")
                      ? "bg-amber-100 text-amber-800 border border-amber-300"
                      : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                  }`}
                >
                  {sections.severity}
                </span>
              )}
              {sections.confidence && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white text-slate-700 border border-slate-200">
                  {sections.confidence} Confidence
                </span>
              )}
            </div>
          </div>

          {sections.differentials && sections.differentials.length > 0 && (
            <div className="text-[11px] text-slate-600 pt-1 border-t border-emerald-100 flex items-center gap-1.5">
              <span className="font-semibold text-slate-500">Differential Rule-Outs:</span>
              <span>{sections.differentials.join(", ")}</span>
            </div>
          )}
        </div>
      )}

      {/* Immediate Biosecurity Actions */}
      {sections.immediateActions.length > 0 && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>Immediate Biosecurity Actions (First 2 Hours)</span>
          </div>
          <ul className="space-y-1.5 pl-1">
            {sections.immediateActions.map((action, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Required Veterinary Treatments & Medication */}
      {sections.treatments.length > 0 && (
        <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
            <Pill className="w-4 h-4 text-emerald-600" />
            <span>Required Veterinary Medication & Dosages</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {sections.treatments.map((tr, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg bg-white border border-emerald-100 text-xs space-y-1 shadow-2xs"
              >
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>{tr.name}</span>
                  {tr.costTier && (
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {tr.costTier}
                    </span>
                  )}
                </div>
                <div className="text-slate-600 text-[11px] leading-relaxed">{tr.dosage}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Antibiotic Stewardship & Withdrawal Alert */}
      {sections.antibioticWarning && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-[11px] uppercase tracking-wider text-amber-800">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Antibiotic Stewardship & Withdrawal</span>
          </div>
          <div className="text-[11px] leading-relaxed">{sections.antibioticWarning}</div>
          {sections.withdrawalPeriod && (
            <div className="text-[11px] font-semibold text-amber-950 pt-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Withdrawal Period: {sections.withdrawalPeriod}</span>
            </div>
          )}
        </div>
      )}

      {/* General / Additional Text if not structured */}
      {sections.otherText && (
        <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans text-slate-700 pt-1">
          {sections.otherText}
        </div>
      )}

      {/* Emergency Veterinary Referral Criteria */}
      {sections.vetReferral && (
        <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200 text-rose-900 text-[11px] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Veterinary Referral: </span>
            <span>{sections.vetReferral}</span>
          </div>
        </div>
      )}

      {/* Interactive Quick-Reply Chips for the Latest Message */}
      {isLatest && onQuickReply && (
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span className="flex items-center gap-1 text-emerald-700">
              <Sparkles className="w-3 h-3" />
              Quick-Reply Suggestions:
            </span>
            <span className="text-[10px] text-slate-400 font-normal">Tap to respond</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              "🐣 Broilers (3-4 weeks)",
              "🐥 Chicks (1-2 weeks)",
              "🐔 Layers (25+ weeks)",
              "🚨 High Mortality (>20 birds today)",
              "⚠️ Mild Mortality (1-5 birds)",
              "🥣 Feed intake dropped 30%",
              "💧 Birds refusing to drink water",
              "❓ Can I medicate the whole shed?",
              "❓ What is the meat withdrawal period?",
            ].map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onQuickReply(chip)}
                className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 transition flex items-center gap-1 active:scale-95 shadow-2xs"
              >
                <span>{chip}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface ParsedAvianSections {
  visualFinding?: string;
  diseaseName?: string;
  severity?: string;
  confidence?: string;
  differentials?: string[];
  immediateActions: string[];
  treatments: Array<{ name: string; dosage: string; costTier?: string }>;
  antibioticWarning?: string;
  withdrawalPeriod?: string;
  vetReferral?: string;
  otherText?: string;
}

function parseAvianResponse(raw: string): ParsedAvianSections {
  const result: ParsedAvianSections = {
    immediateActions: [],
    treatments: [],
  };

  // If text does not follow structured format, pass raw as otherText
  if (!raw.includes("###") && !raw.includes("Clinical Assessment") && !raw.includes("Biosecurity")) {
    result.otherText = raw;
    return result;
  }

  // 1. Visual Finding
  const visualMatch = raw.match(/📷\s*\*\*Visual Pathology Finding:\*\*\s*([\s\S]*?)(?=\n\n|###|$)/);
  if (visualMatch) {
    result.visualFinding = visualMatch[1].trim();
  }

  // 2. Primary Clinical Assessment & Disease
  const diseaseMatch = raw.match(/Primary Clinical Assessment:\s*\*\*(.*?)\*\*/);
  if (diseaseMatch) {
    result.diseaseName = diseaseMatch[1].trim();
  } else {
    // Try generic header
    const altDisease = raw.match(/###\s*🩺\s*(.*?)(?=\n|$)/);
    if (altDisease) {
      result.diseaseName = altDisease[1].replace(/[*#]/g, "").trim();
    }
  }

  // 3. Severity Level
  const severityMatch = raw.match(/Severity Level:\s*\*\*?([A-Z]+)\*\*?/i);
  if (severityMatch) {
    result.severity = severityMatch[1].toUpperCase().trim();
  }

  // 4. Diagnostic Confidence
  const confMatch = raw.match(/Confidence:\s*\*\*?(\d+%?)\*\*?/i);
  if (confMatch) {
    result.confidence = confMatch[1].trim();
  }

  // 5. Differentials
  const diffMatch = raw.match(/Differential Diagnoses:\s*([\s\S]*?)(?=\n\n|####|$)/);
  if (diffMatch) {
    result.differentials = diffMatch[1]
      .split(/[,;]/)
      .map((s) => s.replace(/[*_]/g, "").trim())
      .filter(Boolean);
  }

  // 6. Immediate Actions
  const actionsMatch = raw.match(/Immediate Biosecurity Actions[^:]*:\s*([\s\S]*?)(?=\n\n####|\n\n💊|\n\n⚠️|$)/);
  if (actionsMatch) {
    const lines = actionsMatch[1].split("\n");
    for (const line of lines) {
      const clean = line.replace(/^\d+\.\s*|-\s*/, "").trim();
      if (clean && clean.length > 5) {
        result.immediateActions.push(clean);
      }
    }
  }

  // 7. Treatments
  const treatmentsMatch = raw.match(/Required Veterinary Medication[^:]*:\s*([\s\S]*?)(?=\n\n⚠️|\n\n####|\n\n👨‍⚕️|$)/);
  if (treatmentsMatch) {
    const lines = treatmentsMatch[1].split("\n");
    for (const line of lines) {
      const itemMatch = line.match(/-\s*\*\*(.*?)\*\*:\s*(.*?)(?:\*\(Cost Tier:\s*(.*?)\)\*)?$/);
      if (itemMatch) {
        result.treatments.push({
          name: itemMatch[1].trim(),
          dosage: itemMatch[2].replace(/\*\(.*\)\*/, "").trim(),
          costTier: itemMatch[3]?.trim(),
        });
      } else {
        const clean = line.replace(/^-\s*/, "").trim();
        if (clean.length > 5 && clean.includes(":")) {
          const [n, ...rest] = clean.split(":");
          result.treatments.push({
            name: n.replace(/[*_]/g, "").trim(),
            dosage: rest.join(":").trim(),
          });
        }
      }
    }
  }

  // 8. Antibiotic Warning
  const warningMatch = raw.match(/Antibiotic Stewardship & Withdrawal:\s*([\s\S]*?)(?=\n\n|🕒|👨‍⚕️|$)/);
  if (warningMatch) {
    result.antibioticWarning = warningMatch[1].trim();
  }

  // 9. Withdrawal Period
  const withdrawalMatch = raw.match(/Withdrawal Period:\s*([\s\S]*?)(?=\n\n|👨‍⚕️|$)/);
  if (withdrawalMatch) {
    result.withdrawalPeriod = withdrawalMatch[1].trim();
  }

  // 10. Vet Referral
  const referralMatch = raw.match(/Veterinary Referral:\s*([\s\S]*?)(?=\n\n|📋|$)/);
  if (referralMatch) {
    result.vetReferral = referralMatch[1].trim();
  }

  // If no structured parts were parsed, fall back to otherText
  if (!result.diseaseName && result.immediateActions.length === 0 && result.treatments.length === 0) {
    result.otherText = raw;
  }

  return result;
}
