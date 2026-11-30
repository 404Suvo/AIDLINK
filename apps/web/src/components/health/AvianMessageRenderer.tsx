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

export type LanguageCode = "en" | "hi" | "bn";

interface AvianMessageRendererProps {
  messageText: string;
  isLatest: boolean;
  language?: LanguageCode;
  onQuickReply?: (replyText: string) => void;
  onOpenReport?: () => void;
  onSpeak?: () => void;
  isSpeaking?: boolean;
}

const UI_TEXT = {
  en: {
    visualTitle: "Visual Pathology Image Inspection",
    conditionLabel: "Identified Avian Condition",
    confidence: "Confidence",
    differentialLabel: "Differential Rule-Outs:",
    biosecurityTitle: "Immediate Biosecurity Actions (First 2 Hours)",
    medicationTitle: "Required Veterinary Medication & Dosages",
    antibioticTitle: "Antibiotic Stewardship & Withdrawal",
    withdrawalLabel: "Withdrawal Period:",
    referralLabel: "Veterinary Referral:",
    quickReplyTitle: "Quick-Reply Suggestions:",
    quickReplySubtitle: "Tap to respond",
    chips: [
      "🐣 Broilers (3-4 weeks)",
      "🐥 Chicks (1-2 weeks)",
      "🐔 Layers (25+ weeks)",
      "🚨 High Mortality (>20 birds today)",
      "⚠️ Mild Mortality (1-5 birds)",
      "🥣 Feed intake dropped 30%",
      "💧 Birds refusing to drink water",
      "❓ Can I medicate the whole shed?",
      "❓ What is the meat withdrawal period?",
    ],
  },
  hi: {
    visualTitle: "विजुअल पैथोलॉजी तस्वीर जांच",
    conditionLabel: "पहचानी गई पक्षी बीमारी",
    confidence: "सटीकता",
    differentialLabel: "अन्य संभावित बीमारियां:",
    biosecurityTitle: "तत्काल जैव सुरक्षा उपाय (पहले 2 घंटे)",
    medicationTitle: "अनुशंसित पशु चिकित्सा दवा और सटीक खुराक",
    antibioticTitle: "एंटीबायोटिक प्रबंधन और विथड्रॉल चेतावनी",
    withdrawalLabel: "विथड्रॉल अवधि:",
    referralLabel: "पशु चिकित्सक परामर्श:",
    quickReplyTitle: "त्वरित उत्तर सुझाव:",
    quickReplySubtitle: "उत्तर देने के लिए टैप करें",
    chips: [
      "🐣 ब्रॉयलर (3-4 सप्ताह)",
      "🐥 चूजे (1-2 सप्ताह)",
      "🐔 लेयर्स (25+ सप्ताह)",
      "🚨 अधिक मृत्यु दर (>20 पक्षी)",
      "⚠️ हल्की मृत्यु दर (1-5 पक्षी)",
      "💧 पानी पीना बंद कर दिया",
      "🥣 दाना खाना 30% कम हो गया",
      "❓ क्या पूरे शेड के पानी में दवा दे सकते हैं?",
      "❓ दवा का मीट विथड्रॉल समय क्या है?",
    ],
  },
  bn: {
    visualTitle: "ভিজ্যুয়াল প্যাথলজি ছবি পরীক্ষা",
    conditionLabel: "শনাক্তকৃত পোল্ট্রি রোগ ও স্বাস্থ্যাবস্থা",
    confidence: "নির্ভুলতা",
    differentialLabel: "বিকল্প রোগসমূহ:",
    biosecurityTitle: "তাৎক্ষণিক বায়োসিকিউরিটি ব্যবস্থা (প্রথম ২ ঘণ্টা)",
    medicationTitle: "প্রয়োজনীয় পশুচিকিৎসা ওষুধ ও সঠিক ডোজ",
    antibioticTitle: "অ্যান্টিবায়োটিক সতর্কতা ও উইথড্রয়াল সময়",
    withdrawalLabel: "উইথড্রয়াল সময়সীমা:",
    referralLabel: "পশুচিকিৎসক রেফারেল:",
    quickReplyTitle: "দ্রুত উত্তর দেওয়ার অপশন:",
    quickReplySubtitle: "ট্যাপ করে সরাসরি উত্তর দিন",
    chips: [
      "🐣 ব্রয়লার (৩-৪ সপ্তাহ)",
      "🐥 বাচ্চা (১-২ সপ্তাহ)",
      "🐔 লেয়ার (২৫+ সপ্তাহ)",
      "🚨 উচ্চ মৃত্যুহার (>২০ টি পাখি)",
      "⚠️ হালকা মৃত্যুহার (১-৫ টি)",
      "💧 পানি খাওয়া বন্ধ করেছে",
      "🥣 খাবার গ্রহণ ৩০% কমেছে",
      "❓ পুরো শেডের খাবার পানিতে ওষুধ দেব?",
      "❓ মাংস বিক্রির উইথড্রয়াল সময় কত?",
    ],
  },
};

export function AvianMessageRenderer({
  messageText,
  isLatest,
  language = "en",
  onQuickReply,
  onOpenReport,
  onSpeak,
  isSpeaking,
}: AvianMessageRendererProps) {
  const t = UI_TEXT[language] || UI_TEXT.en;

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
              {t.visualTitle}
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
                  {t.conditionLabel}
                </span>
                <span className="text-sm font-bold text-slate-900">{sections.diseaseName}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {sections.severity && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                    sections.severity.includes("CRITICAL") || sections.severity.includes("মারাত্মক") || sections.severity.includes("गंभीर")
                      ? "bg-rose-100 text-rose-800 border border-rose-300"
                      : sections.severity.includes("HIGH") || sections.severity.includes("উচ্চ")
                      ? "bg-amber-100 text-amber-800 border border-amber-300"
                      : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                  }`}
                >
                  {sections.severity}
                </span>
              )}
              {sections.confidence && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white text-slate-700 border border-slate-200">
                  {sections.confidence} {t.confidence}
                </span>
              )}
            </div>
          </div>

          {sections.differentials && sections.differentials.length > 0 && (
            <div className="text-[11px] text-slate-600 pt-1 border-t border-emerald-100 flex items-center gap-1.5">
              <span className="font-semibold text-slate-500">{t.differentialLabel}</span>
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
            <span>{t.biosecurityTitle}</span>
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
            <span>{t.medicationTitle}</span>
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
            <span>{t.antibioticTitle}</span>
          </div>
          <div className="text-[11px] leading-relaxed">{sections.antibioticWarning}</div>
          {sections.withdrawalPeriod && (
            <div className="text-[11px] font-semibold text-amber-950 pt-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>{t.withdrawalLabel} {sections.withdrawalPeriod}</span>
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
            <span className="font-bold">{t.referralLabel} </span>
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
              {t.quickReplyTitle}
            </span>
            <span className="text-[10px] text-slate-400 font-normal">{t.quickReplySubtitle}</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {t.chips.map((chip, idx) => (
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
  if (
    !raw.includes("###") &&
    !raw.includes("Clinical Assessment") &&
    !raw.includes("ক্লিনিক্যাল") &&
    !raw.includes("चिकित्सीय") &&
    !raw.includes("Biosecurity") &&
    !raw.includes("বায়োসিকিউরিটি") &&
    !raw.includes("जैव सुरक्षा")
  ) {
    result.otherText = raw;
    return result;
  }

  // 1. Visual Finding (EN / BN / HI)
  const visualMatch = raw.match(
    /(?:📷\s*\*\*?(?:Visual Pathology Finding|ভিজ্যুয়াল প্যাথলজি পরিদর্শন|विजुअल पैथोलॉजी जांच):?\*\*?\s*)([\s\S]*?)(?=\n\n|###|$)/
  );
  if (visualMatch) {
    result.visualFinding = visualMatch[1].trim();
  }

  // 2. Primary Clinical Assessment & Disease
  const diseaseMatch = raw.match(
    /(?:Primary Clinical Assessment|প্রাথমিক ক্লিনিক্যাল মূল্যায়ন|प्राथमिक चिकित्सीय मूल्यांकन):\s*\*\*(.*?)\*\*/
  );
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
  const severityMatch = raw.match(
    /(?:Severity Level|তীব্রতার মাত্রা \(Severity\)|गंभीरता स्तर \(Severity\)|Severity):\s*\*\*?([^\n*]+)\*\*?/i
  );
  if (severityMatch) {
    result.severity = severityMatch[1].toUpperCase().trim();
  }

  // 4. Diagnostic Confidence
  const confMatch = raw.match(
    /(?:Confidence|সম্ভাব্য নির্ভুলতা \(Confidence\)|नैदानिक विश्वास \(Confidence\)):\s*\*\*?(\d+%?)\*\*?/i
  );
  if (confMatch) {
    result.confidence = confMatch[1].trim();
  }

  // 5. Differentials
  const diffMatch = raw.match(
    /(?:Differential Diagnoses|বিকল্প রোগসমূহ \(Differentials\)|संभावित अन्य बीमारियां):\s*([\s\S]*?)(?=\n\n|####|$)/
  );
  if (diffMatch) {
    result.differentials = diffMatch[1]
      .split(/[,;]/)
      .map((s) => s.replace(/[*_]/g, "").trim())
      .filter(Boolean);
  }

  // 6. Immediate Actions
  const actionsMatch = raw.match(
    /(?:Immediate Biosecurity Actions|তাৎক্ষণিক বায়োসিকিউরিটি ব্যবস্থা|तत्काल जैव सुरक्षा उपाय)[^:]*:\s*([\s\S]*?)(?=\n\n####|\n\n💊|\n\n⚠️|$)/
  );
  if (actionsMatch) {
    const lines = actionsMatch[1].split("\n");
    for (const line of lines) {
      const clean = line.replace(/^(?:\d+|[১-৯]|[१-९])\.\s*|-\s*/, "").trim();
      if (clean && clean.length > 5) {
        result.immediateActions.push(clean);
      }
    }
  }

  // 7. Treatments
  const treatmentsMatch = raw.match(
    /(?:Required Veterinary Medication|প্রয়োজনীয় পশুচিকিৎসা ওষুধ|आवश्यक पशु चिकित्सा दवा)[^:]*:\s*([\s\S]*?)(?=\n\n⚠️|\n\n####|\n\n👨‍⚕️|$)/
  );
  if (treatmentsMatch) {
    const lines = treatmentsMatch[1].split("\n");
    for (const line of lines) {
      const itemMatch = line.match(/-\s*\*\*(.*?)\*\*:\s*(.*?)(?:\*\(.*?(?:Cost Tier|খরচ|লাগত):\s*(.*?)(?:\||\)).*?\))?$/);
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
  const warningMatch = raw.match(
    /(?:Antibiotic Stewardship & Withdrawal|অ্যান্টিবায়োটিক সতর্কতা|एंटीबायोटिक चेतावनी):\s*([\s\S]*?)(?=\n\n|🕒|👨‍⚕️|$)/
  );
  if (warningMatch) {
    result.antibioticWarning = warningMatch[1].trim();
  }

  // 9. Withdrawal Period
  const withdrawalMatch = raw.match(
    /(?:Withdrawal Period|উইথড্রয়াল সময়সীমা|विथड्रॉल अवधि):\s*([\s\S]*?)(?=\n\n|👨‍⚕️|$)/
  );
  if (withdrawalMatch) {
    result.withdrawalPeriod = withdrawalMatch[1].trim();
  }

  // 10. Vet Referral
  const referralMatch = raw.match(
    /(?:Veterinary Referral|পশুচিকিৎসক রেফারেল|पशु चिकित्सक सलाह):\s*([\s\S]*?)(?=\n\n|📋|$)/
  );
  if (referralMatch) {
    result.vetReferral = referralMatch[1].trim();
  }

  // If no structured parts were parsed, fall back to otherText
  if (!result.diseaseName && result.immediateActions.length === 0 && result.treatments.length === 0) {
    result.otherText = raw;
  }

  return result;
}
