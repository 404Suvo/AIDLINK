"use client";

import React, { useEffect, useRef, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { CameraCaptureModal } from "@/components/health/CameraCaptureModal";
import { HealthReportModal } from "@/components/health/HealthReportModal";
import { AvianMessageRenderer, LanguageCode } from "@/components/health/AvianMessageRenderer";
import { apiRequest } from "@/lib/api";
import { Farm, Flock, HealthCase, HealthMessage, HealthReport } from "@/types";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  MessageSquare,
  Mic,
  MicOff,
  Pill,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

const SYMPTOM_CATEGORIES_BY_LANG = {
  en: [
    {
      category: "Droppings & Digestive",
      icon: "💩",
      items: [
        "Bloody / Red Droppings",
        "Greenish Watery Diarrhea",
        "White Chalky Droppings",
        "Undigested Feed in Litter",
        "Mucoid Stool",
      ],
    },
    {
      category: "Head, Eyes & Comb",
      icon: "👁️",
      items: [
        "Swollen Face / Head",
        "Crusty / Closed Eyelids",
        "Foamy Eye Discharge",
        "Pale / Shrunken Comb",
        "Cyanotic (Blue) Comb",
        "Wart-like Scabs / Nodules",
      ],
    },
    {
      category: "Respiratory",
      icon: "🫁",
      items: [
        "Wheezing / Rattling Sound",
        "Open-Beak Gasping",
        "Frequent Sneezing",
        "Tail Bobbing with Breath",
      ],
    },
    {
      category: "Posture & Behavior",
      icon: "🦵",
      items: [
        "Huddled with Ruffled Feathers",
        "Drooping Wings",
        "Twisted Neck (Torticollis)",
        "Leg Paralysis / Lameness",
        "Severe Heat Panting",
        "Sudden Water Refusal",
      ],
    },
  ],
  hi: [
    {
      category: "मल व पाचन (Droppings)",
      icon: "💩",
      items: [
        "खूनी या लाल दस्त (Bloody Stool)",
        "हरा पतला दस्त (Green Diarrhea)",
        "सफेद चूने जैसी बीट (White Chalky)",
        "मल में बिना पचा दाना (Undigested Feed)",
        "चिपचिपा आंवयुक्त मल (Mucoid)",
      ],
    },
    {
      category: "सिर, आँखें व कलगी (Head & Eyes)",
      icon: "👁️",
      items: [
        "चेहरा व सिर में सूजन (Swollen Head)",
        "आंखें चिपकना या बंद होना (Crusty Eye)",
        "आंखों से झाग निकलना (Foamy Eye)",
        "पीली या सूखी कलगी (Pale Comb)",
        "नीली या काली कलगी (Cyanotic Comb)",
        "चेचक के काले मस्से/खुरंड (Pox Scabs)",
      ],
    },
    {
      category: "श्वसन तंत्र (Respiratory)",
      icon: "🫁",
      items: [
        "गले से घरघराहট (Rattling / Wheezing)",
        "मुंह खोलकर हांफना (Open-Beak Gasping)",
        "बार-बार छींकना (Sneezing)",
        "सांस के साथ पूंछ हिलना (Tail Bobbing)",
      ],
    },
    {
      category: "मुद्रा व व्यवहार (Posture)",
      icon: "🦵",
      items: [
        "सुस्त होकर पंख फुलाना (Huddled)",
        "पंख लटक जाना (Drooping Wings)",
        "गर्दन का मुड़ना (Twisted Neck)",
        "लंगड़ाना या पैर सुन्न होना (Lameness)",
        "गर्मी से अत्यधिक हांफना (Heat Stress)",
        "अचानक पानी पीना बंद करना (Water Refusal)",
      ],
    },
  ],
  bn: [
    {
      category: "মল ও হজমতন্ত্র (Droppings)",
      icon: "💩",
      items: [
        "রক্তযুক্ত লাল পায়খানা (Bloody Stool)",
        "সবুজ পাতলা পায়খানা (Green Diarrhea)",
        "সাদা চুনের মতো মল (White Chalky)",
        "মলে অপাচ্য খাবার কণা (Undigested Feed)",
        "আমযুক্ত পিচ্ছিল পায়খানা (Mucoid)",
      ],
    },
    {
      category: "মাথা, চোখ ও ঝুঁটি (Head & Eyes)",
      icon: "👁️",
      items: [
        "মুখ বা মাথা ফোলা (Swollen Face)",
        "চোখ বন্ধ বা আঠালো হওয়া (Crusty Eye)",
        "চোখের কোণে ফেনা জমা (Foamy Eye)",
        "ফ্যাকাশে বা শুকিয়ে যাওয়া ঝুঁটি (Pale Comb)",
        "কালো বা নীলচে ঝুঁটি (Cyanotic Comb)",
        "বসন্তের কালো গুটি বা খোসা (Pox Scabs)",
      ],
    },
    {
      category: "শ্বাসতন্ত্র (Respiratory)",
      icon: "🫁",
      items: [
        "ঘড়ঘড় শব্দ বা সাঁই সাঁই (Wheezing / Rales)",
        "হাঁ করে শ্বাস নেওয়া (Open-Beak Gasping)",
        "ঘন ঘন হাঁচি (Sneezing)",
        "লেজ দুলিয়ে শ্বাস টানা (Tail Bobbing)",
      ],
    },
    {
      category: "ভঙ্গি ও আচরণ (Posture)",
      icon: "🦵",
      items: [
        "ঝিমাচ্ছে ও পালক ফুলিয়ে বসা (Huddled)",
        "ডানা ঝুলে পড়া (Drooping Wings)",
        "ঘাড় বাঁকা বা খিঁচুনি (Twisted Neck)",
        "পায়ে ভর না দিতে পারা / খোঁড়ানো (Lameness)",
        "গরমে তীব্র হাঁপানো (Heat Panting)",
        "হঠাৎ পানি খাওয়া বন্ধ করা (Water Refusal)",
      ],
    },
  ],
};

export default function HealthAssistantPage() {
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [cases, setCases] = useState<HealthCase[]>([]);
  const [selectedCase, setSelectedCase] = useState<HealthCase | null>(null);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [flocks, setFlocks] = useState<Flock[]>([]);

  // Message composer state
  const [inputText, setInputText] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  // New Case Modal State
  const [isNewCaseOpen, setIsNewCaseOpen] = useState(false);
  const [newCaseTitle, setNewCaseTitle] = useState("");
  const [newCaseFarmId, setNewCaseFarmId] = useState("");
  const [newCaseFlockId, setNewCaseFlockId] = useState("");

  // Camera and Report Modals
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [activeReport, setActiveReport] = useState<HealthReport | null>(null);
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [showCaseDrawer, setShowCaseDrawer] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Voice Input (Speech-to-Text) and Read-Aloud (Text-to-Speech)
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function toggleVoiceInput() {
    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (err) {
          console.warn("Error stopping speech recognition:", err);
        }
      }
      setIsListening(false);
      return;
    }

    if (typeof window === "undefined") return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser. Please try Google Chrome or Edge.");
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language === "bn" ? "bn-IN" : language === "hi" ? "hi-IN" : "en-US";

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            transcript += event.results[i][0].transcript;
          }
        }
        if (transcript.trim()) {
          setInputText((prev) => (prev ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
        }
      };

      recognition.onerror = (event: any) => {
        console.warn("Speech recognition error:", event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch (err) {
      console.error("Failed to start speech recognition:", err);
      setIsListening(false);
    }
  }

  function handleSpeakMessage(messageId: string, text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      alert("Text-to-speech is not supported in this browser.");
      return;
    }

    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();
    // Strip markdown formatting symbols so it sounds natural
    const cleanText = text.replace(/[*#_`]/g, "").trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = language === "bn" ? "bn-IN" : language === "hi" ? "hi-IN" : "en-US";
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);
    setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  }

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [selectedCase?.messages, isSending]);

  async function loadInitialData() {
    setIsLoading(true);
    try {
      const [casesData, farmsData, flocksData] = await Promise.all([
        apiRequest<HealthCase[]>("/health-assistant/cases"),
        apiRequest<Farm[]>("/farms/"),
        apiRequest<Flock[]>("/farms/flocks/all"),
      ]);
      setCases(casesData);
      setFarms(farmsData);
      setFlocks(flocksData);

      if (casesData.length > 0) {
        await selectCase(casesData[0].id);
      }
    } catch (err) {
      console.error("Failed to load health assistant initial data:", err);
    } finally {
      setIsLoading(false);
    }
  }

  async function selectCase(caseId: string) {
    try {
      const detailedCase = await apiRequest<HealthCase>(`/health-assistant/cases/${caseId}`);
      setSelectedCase(detailedCase);
      if (detailedCase.report) {
        setActiveReport(detailedCase.report);
      } else {
        setActiveReport(null);
      }
      setShowCaseDrawer(false);
    } catch (err) {
      console.error("Failed to fetch case detail:", err);
    }
  }

  function toggleSymptom(symptom: string) {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom) ? prev.filter((s) => s !== symptom) : [...prev, symptom]
    );
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase || (!inputText.trim() && !attachedImage && selectedSymptoms.length === 0)) return;

    setIsSending(true);
    try {
      const updatedCase = await apiRequest<HealthCase>(
        `/health-assistant/cases/${selectedCase.id}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            message_text: inputText.trim() || (attachedImage ? "Uploaded visual pathology photo for examination." : "Evaluating selected symptoms."),
            image_data: attachedImage,
            symptoms: selectedSymptoms,
            language: language,
          }),
        }
      );

      setSelectedCase(updatedCase);
      if (updatedCase.report) {
        setActiveReport(updatedCase.report);
      }

      // Reset inputs
      setInputText("");
      setAttachedImage(null);
      setSelectedSymptoms([]);

      // Update in cases list
      setCases((prev) =>
        prev.map((c) => (c.id === updatedCase.id ? { ...c, ...updatedCase } : c))
      );
    } catch (err: any) {
      console.error("Failed to send message:", err);
      alert(err.message || "Failed to submit message to AI Health Assistant.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleCreateNewCase(e: React.FormEvent) {
    e.preventDefault();
    if (!newCaseTitle.trim()) return;

    try {
      const createdCase = await apiRequest<HealthCase>("/health-assistant/cases", {
        method: "POST",
        body: JSON.stringify({
          title: newCaseTitle.trim(),
          farm_id: newCaseFarmId || undefined,
          flock_id: newCaseFlockId || undefined,
          initial_message: "Opening new avian health consultation for clinical triage.",
          symptoms: selectedSymptoms,
          image_data: attachedImage,
          language: language,
        }),
      });

      setCases((prev) => [createdCase, ...prev]);
      setSelectedCase(createdCase);
      setIsNewCaseOpen(false);
      setNewCaseTitle("");
      setNewCaseFarmId("");
      setNewCaseFlockId("");
      setAttachedImage(null);
      setSelectedSymptoms([]);
    } catch (err: any) {
      console.error("Failed to create case:", err);
      alert(err.message || "Failed to create health case.");
    }
  }

  async function handleGenerateReport() {
    if (!selectedCase) return;
    setIsGeneratingReport(true);
    try {
      const report = await apiRequest<HealthReport>(
        `/health-assistant/cases/${selectedCase.id}/generate-report`,
        { method: "POST" }
      );
      setActiveReport(report);
      setSelectedCase((prev) => (prev ? { ...prev, report, status: "REPORT_GENERATED" } : prev));
      setIsReportOpen(true);
    } catch (err: any) {
      console.error("Failed to generate report:", err);
      alert(err.message || "Failed to generate veterinary report.");
    } finally {
      setIsGeneratingReport(false);
    }
  }

  async function handleResolveCase() {
    if (!selectedCase) return;
    if (!confirm("Are you sure you want to mark this consultation as RESOLVED?")) return;

    try {
      const updated = await apiRequest<HealthCase>(
        `/health-assistant/cases/${selectedCase.id}/resolve`,
        { method: "POST" }
      );
      setSelectedCase(updated);
      setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err: any) {
      console.error("Failed to resolve case:", err);
      alert(err.message || "Failed to resolve case.");
    }
  }

  return (
    <AppLayout>
      <div className="space-y-4 max-w-6xl mx-auto">
        {/* Top Header & Mobile Case Switcher */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-900/20 shrink-0">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  AI Avian Health Assistant
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Gemini 4 Multimodal
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time visual pathology diagnostics, symptom triage & veterinarian-reviewed care
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Language Switcher: English | हिंदी | বাংলা */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0 shadow-2xs">
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  language === "en"
                    ? "bg-white text-emerald-800 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                title="English"
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage("hi")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  language === "hi"
                    ? "bg-white text-emerald-800 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                title="हिंदी (Hindi)"
              >
                हिंदी
              </button>
              <button
                type="button"
                onClick={() => setLanguage("bn")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  language === "bn"
                    ? "bg-white text-emerald-800 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                title="বাংলা (Bengali)"
              >
                বাংলা
              </button>
            </div>

            {/* Mobile Case Drawer Toggle */}
            <button
              type="button"
              onClick={() => setShowCaseDrawer(!showCaseDrawer)}
              className="lg:hidden flex-1 sm:flex-initial px-3.5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <MessageSquare className="w-4 h-4 text-slate-500" />
              <span>{selectedCase ? selectedCase.case_number : "Select Case"}</span>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => setIsNewCaseOpen(true)}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-900/20 flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              <span>New Case</span>
            </button>
          </div>
        </div>

        {/* Main Work Area: Case List Drawer (Desktop Sidebar / Mobile Drawer) + Active Chat Room */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Cases Sidebar (Visible on Desktop, Drawer on Mobile) */}
          <div
            className={`lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col ${
              showCaseDrawer ? "block fixed inset-4 z-40 lg:static" : "hidden lg:flex"
            } max-h-[750px]`}
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-500" />
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                  Flock Health Cases ({cases.length})
                </h3>
              </div>
              {showCaseDrawer && (
                <button
                  onClick={() => setShowCaseDrawer(false)}
                  className="lg:hidden p-1 rounded-lg text-slate-400 hover:text-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="p-2 overflow-y-auto space-y-1.5 flex-1 divide-y divide-slate-100">
              {cases.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs">
                  No consultation cases yet. Click &ldquo;New Case&rdquo; to begin a flock diagnosis.
                </div>
              ) : (
                cases.map((c) => {
                  const isSelected = selectedCase?.id === c.id;
                  const isCritical = c.severity === "CRITICAL";
                  const isHigh = c.severity === "HIGH";

                  return (
                    <button
                      key={c.id}
                      onClick={() => selectCase(c.id)}
                      className={`w-full text-left p-3 rounded-xl transition-all flex flex-col gap-1.5 ${
                        isSelected
                          ? "bg-emerald-50/80 border border-emerald-300 shadow-xs"
                          : "hover:bg-slate-50 border border-transparent"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-mono text-[11px] font-bold text-slate-500">
                          {c.case_number}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isCritical
                              ? "bg-rose-100 text-rose-800 border border-rose-200"
                              : isHigh
                              ? "bg-amber-100 text-amber-800 border border-amber-200"
                              : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          }`}
                        >
                          {c.severity}
                        </span>
                      </div>

                      <div className="font-bold text-slate-800 text-xs truncate w-full">
                        {c.title}
                      </div>

                      {c.primary_diagnosis && (
                        <div className="text-[11px] text-slate-600 flex items-center gap-1 truncate">
                          <Stethoscope className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span className="truncate">{c.primary_diagnosis}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                        <span>{new Date(c.created_at).toLocaleDateString()}</span>
                        <span className="font-semibold text-slate-600 uppercase tracking-tight">
                          {c.status}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Case Consultation Workspace */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[750px] overflow-hidden">
            {selectedCase ? (
              <>
                {/* Active Case Top Control Bar */}
                <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {selectedCase.case_number}
                      </span>
                      <h2 className="font-bold text-slate-900 text-sm truncate max-w-[280px] sm:max-w-md">
                        {selectedCase.title}
                      </h2>
                    </div>
                    {selectedCase.primary_diagnosis && (
                      <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                        <span className="font-semibold text-slate-700">Diagnosis:</span>
                        <span className="font-bold text-emerald-700">
                          {selectedCase.primary_diagnosis}
                        </span>
                        {selectedCase.confidence_score && (
                          <span className="text-[10px] bg-slate-200 px-1.5 py-0.2 rounded font-bold text-slate-700">
                            {Math.round(selectedCase.confidence_score * 100)}% Match
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center gap-2">
                    {selectedCase.report ? (
                      <button
                        type="button"
                        onClick={() => setIsReportOpen(true)}
                        className="px-3 py-1.5 rounded-xl bg-forest-700 hover:bg-forest-800 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>View Health Report</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleGenerateReport}
                        disabled={isGeneratingReport}
                        className="px-3 py-1.5 rounded-xl bg-forest-600 hover:bg-forest-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 disabled:bg-slate-400 transition"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isGeneratingReport ? "Synthesizing..." : "Generate Health Report"}</span>
                      </button>
                    )}

                    {selectedCase.status !== "RESOLVED" && (
                      <button
                        type="button"
                        onClick={handleResolveCase}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
                        title="Mark case as resolved"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Conversation Chat Stream */}
                <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-50/40">
                  {selectedCase.messages && selectedCase.messages.length > 0 ? (
                    selectedCase.messages.map((m) => {
                      const isFarmer = m.sender_type === "FARMER";

                      return (
                        <div
                          key={m.id}
                          className={`flex gap-3 max-w-[92%] sm:max-w-[85%] ${
                            isFarmer ? "ml-auto flex-row-reverse" : "mr-auto flex-row"
                          }`}
                        >
                          {/* Avatar */}
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white text-xs font-bold shadow-xs ${
                              isFarmer ? "bg-amber-600" : "bg-emerald-600"
                            }`}
                          >
                            {isFarmer ? <User className="w-4 h-4" /> : <Stethoscope className="w-4 h-4" />}
                          </div>

                          {/* Bubble Container */}
                          <div
                            className={`rounded-2xl p-4 shadow-2xs space-y-2.5 ${
                              isFarmer
                                ? "bg-amber-600 text-white rounded-tr-none"
                                : "bg-white text-slate-800 border border-slate-200 rounded-tl-none"
                            }`}
                          >
                            {/* Header Label */}
                            <div className="flex items-center justify-between gap-3 text-[11px] opacity-80">
                              <span className="font-bold">
                                {isFarmer ? "Flock Operator / Farmer" : "PoultryCare Avian Clinician"}
                              </span>
                              <div className="flex items-center gap-2">
                                {!isFarmer && (
                                  <button
                                    type="button"
                                    onClick={() => handleSpeakMessage(m.id, m.message_text)}
                                    className={`p-1 rounded-md transition ${
                                      speakingMessageId === m.id
                                        ? "text-emerald-700 bg-emerald-100 ring-1 ring-emerald-400"
                                        : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                                    }`}
                                    title={
                                      speakingMessageId === m.id
                                        ? "Stop reading aloud"
                                        : "Listen to guidance (Read Aloud)"
                                    }
                                  >
                                    {speakingMessageId === m.id ? (
                                      <VolumeX className="w-3.5 h-3.5 text-emerald-700 animate-pulse" />
                                    ) : (
                                      <Volume2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                                <span>
                                  {new Date(m.created_at).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                            </div>

                            {/* Attached Image if present */}
                            {m.image_data && (
                              <div
                                onClick={() => setEnlargedPhoto(m.image_data!)}
                                className="group relative rounded-xl overflow-hidden border border-black/10 bg-black/5 max-w-[280px] cursor-pointer hover:ring-2 hover:ring-emerald-500 transition shadow-xs"
                                title="Click to view full photo"
                              >
                                <img
                                  src={m.image_data}
                                  alt="Pathology submission"
                                  className="w-full h-auto object-cover max-h-[220px] group-hover:scale-105 transition duration-300"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 flex items-center justify-center transition">
                                  <span className="opacity-0 group-hover:opacity-100 px-2 py-1 rounded bg-black/70 text-white text-[10px] font-bold transition">
                                    Enlarge Photo
                                  </span>
                                </div>
                              </div>
                            )}

                            {/* Symptoms tags attached */}
                            {m.structured_data?.symptoms && m.structured_data.symptoms.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {m.structured_data.symptoms.map((s, i) => (
                                  <span
                                    key={i}
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                      isFarmer
                                        ? "bg-amber-700 text-amber-100 border border-amber-500/50"
                                        : "bg-slate-100 text-slate-700 border border-slate-200"
                                    }`}
                                  >
                                    {s}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Message Text & Structured Clinical Chatbot Cards */}
                            {isFarmer ? (
                              <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans">
                                {m.message_text}
                              </div>
                            ) : (
                              <AvianMessageRenderer
                                messageText={m.message_text}
                                isLatest={
                                  Boolean(
                                    selectedCase.messages &&
                                      m.id === selectedCase.messages[selectedCase.messages.length - 1].id
                                  )
                                }
                                language={language}
                                onQuickReply={(replyText) => {
                                  setInputText((prev) => (prev ? `${prev.trim()} ${replyText}` : replyText));
                                }}
                                onOpenReport={() => setIsReportOpen(true)}
                                onSpeak={() => handleSpeakMessage(m.id, m.message_text)}
                                isSpeaking={speakingMessageId === m.id}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      No messages yet in this case. Send a message or photo below to start.
                    </div>
                  )}

                  {isSending && (
                    <div className="flex items-center gap-3 mr-auto max-w-sm">
                      <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Stethoscope className="w-4 h-4 animate-pulse" />
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none p-3.5 shadow-2xs text-xs text-slate-600 flex items-center gap-2">
                        <div className="w-3 h-3 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                        <span>
                          {language === "bn"
                            ? "জেমিনি ৪ দিয়ে লক্ষণ ও ছবি বিশ্লেষণ করা হচ্ছে..."
                            : language === "hi"
                            ? "जेमिनी ४ द्वारा लक्षण और रोग की जांच की जा रही है..."
                            : "Analyzing visual pathology & symptoms with Gemini 4..."}
                        </span>
                      </div>
                    </div>
                  )}

                  <div ref={chatBottomRef} />
                </div>

                {/* Symptom Quick Chips Carousel */}
                <div className="px-4 py-2 border-t border-slate-100 bg-white">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      {language === "bn"
                        ? "পরামর্শে যুক্ত করতে লক্ষণের চিহ্নে ট্যাপ করুন:"
                        : language === "hi"
                        ? "परामर्श में जोड़ने के लिए लक्षण चिप्स पर टैप करें:"
                        : "Tap Symptom Chips to Attach to Consultation:"}
                    </span>
                    {selectedSymptoms.length > 0 && (
                      <button
                        onClick={() => setSelectedSymptoms([])}
                        className="text-[10px] text-rose-600 hover:underline"
                      >
                        {language === "bn"
                          ? `মুছে ফেলুন (${selectedSymptoms.length})`
                          : language === "hi"
                          ? `चयन हटाएं (${selectedSymptoms.length})`
                          : `Clear Selected (${selectedSymptoms.length})`}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 no-scrollbar">
                    {(SYMPTOM_CATEGORIES_BY_LANG[language] || SYMPTOM_CATEGORIES_BY_LANG.en).flatMap((c) =>
                      c.items.map((symptom) => {
                        const isSelected = selectedSymptoms.includes(symptom);
                        return (
                          <button
                            key={symptom}
                            type="button"
                            onClick={() => toggleSymptom(symptom)}
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1 shrink-0 ${
                              isSelected
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                            }`}
                          >
                            <span>{c.icon}</span>
                            <span>{symptom}</span>
                            {isSelected && <X className="w-3 h-3 ml-0.5" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Attached Photo Preview Bar */}
                {attachedImage && (
                  <div className="px-4 py-2 bg-emerald-50 border-t border-emerald-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={attachedImage}
                        alt="Photo preview"
                        className="w-10 h-10 object-cover rounded-lg border border-emerald-300 shadow-2xs"
                      />
                      <span className="text-xs font-bold text-emerald-900">
                        {language === "bn"
                          ? "ছবি সংযুক্ত হয়েছে — জেমিনি রোগ বিশ্লেষণের জন্য প্রস্তুত"
                          : language === "hi"
                          ? "तस्वीर संलग्न है — जेमिनी रोग विश्लेषण के लिए तैयार"
                          : "Visual Pathology Photo Ready for Gemini Analysis"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedImage(null)}
                      className="p-1 rounded-lg text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 transition"
                      title="Remove image"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Active Listening Audio Banner */}
                {isListening && (
                  <div className="px-4 py-2.5 bg-rose-50 border-t border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-800">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600"></span>
                      </span>
                      <span className="font-semibold">
                        {language === "bn"
                          ? "আপনার কথা শোনা হচ্ছে... পাখির লক্ষণ স্পষ্টভাবে বলুন।"
                          : language === "hi"
                          ? "आपकी आवाज सुन रहे हैं... पक्षियों के लक्षण स्पष्ट बोलें।"
                          : "Listening to your voice... Speak bird symptoms clearly."}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] shadow-xs transition"
                    >
                      {language === "bn"
                        ? "বলা সমাপ্ত করুন"
                        : language === "hi"
                        ? "बोलना समाप्त करें"
                        : "Finish Speaking"}
                    </button>
                  </div>
                )}

                {/* Message Input Bar */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 sm:p-4 bg-white border-t border-slate-200 flex items-center gap-2"
                >
                  {/* Camera Shutter Button */}
                  <button
                    type="button"
                    onClick={() => setIsCameraOpen(true)}
                    className="p-2.5 sm:p-3 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 transition flex items-center justify-center shrink-0 border border-slate-200"
                    title={
                      language === "bn"
                        ? "মল, চোখ বা পাখির ছবি তুলতে ক্যামেরা খুলুন"
                        : language === "hi"
                        ? "बीट, आंख या पक्षी की फोटो लेने के लिए कैमरा खोलें"
                        : "Open Camera to capture droppings, eye, or bird photo"
                    }
                  >
                    <Camera className="w-5 h-5" />
                  </button>

                  {/* Microphone Voice Input Button */}
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className={`p-2.5 sm:p-3 rounded-xl transition flex items-center justify-center shrink-0 border ${
                      isListening
                        ? "bg-rose-600 hover:bg-rose-700 text-white border-rose-700 animate-pulse shadow-md shadow-rose-600/30"
                        : "bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 border-slate-200"
                    }`}
                    title={
                      isListening
                        ? language === "bn"
                          ? "শোনা হচ্ছে... থামাতে ট্যাপ করুন"
                          : language === "hi"
                          ? "सुन रहे हैं... रोकने के लिए टैप करें"
                          : "Listening... Tap to finish"
                        : language === "bn"
                        ? "মুখে বলে লক্ষণ জানাতে ট্যাপ করুন (ভয়েস ইনপুট)"
                        : language === "hi"
                        ? "बोलकर लक्षण बताने के लिए टैप करें (वॉइस इनपुट)"
                        : "Tap to speak symptoms (Voice Input)"
                    }
                  >
                    {isListening ? <MicOff className="w-5 h-5 text-white" /> : <Mic className="w-5 h-5" />}
                  </button>

                  {/* Text Input */}
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={
                      language === "bn"
                        ? "লক্ষণ, পাখির বয়স লিখুন বা চিকিৎসা সংক্রান্ত প্রশ্ন করুন..."
                        : language === "hi"
                        ? "लक्षण, पक्षियों की उम्र बताएं या पशु चिकित्सा प्रश्न पूछें..."
                        : "Describe symptoms, mortality, bird age, or ask veterinary question..."
                    }
                    disabled={isSending}
                    className="flex-1 px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-xs sm:text-sm text-slate-900"
                  />

                  {/* Send Button */}
                  <button
                    type="submit"
                    disabled={isSending || (!inputText.trim() && !attachedImage && selectedSymptoms.length === 0)}
                    className="p-2.5 sm:p-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white transition flex items-center justify-center shrink-0 shadow-md shadow-emerald-900/20"
                    title={
                      language === "bn"
                        ? "এআই সহকারীকে পাঠান"
                        : language === "hi"
                        ? "एआई सहायक को भेजें"
                        : "Send to AI Assistant"
                    }
                  >
                    <Send className="w-5 h-5" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
                <Stethoscope className="w-12 h-12 text-slate-300 mb-3" />
                <h3 className="text-base font-bold text-slate-700">No Case Selected</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Select an existing flock consultation from the list or create a new case to begin.
                </p>
                <button
                  onClick={() => setIsNewCaseOpen(true)}
                  className="mt-4 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Start New Consultation
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Camera Capture Modal */}
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(img) => setAttachedImage(img)}
      />

      {/* Photo Lightbox / Enlarged View Modal */}
      {enlargedPhoto && (
        <div
          onClick={() => setEnlargedPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full max-h-[90vh] flex flex-col items-center cursor-default"
          >
            <button
              onClick={() => setEnlargedPhoto(null)}
              className="absolute -top-11 right-0 text-white/80 hover:text-white p-1.5 rounded-full bg-white/10 hover:bg-white/20 transition"
              title="Close photo"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={enlargedPhoto}
              alt="Enlarged visual pathology"
              className="max-w-full max-h-[80vh] object-contain rounded-2xl border border-white/20 shadow-2xl"
            />
            <div className="mt-2 text-center text-xs text-slate-300 font-semibold tracking-wide">
              Visual Pathology Specimen (Full Resolution)
            </div>
          </div>
        </div>
      )}

      {/* Structured Health Report Modal */}
      {selectedCase && activeReport && (
        <HealthReportModal
          isOpen={isReportOpen}
          onClose={() => setIsReportOpen(false)}
          healthCase={selectedCase}
          report={activeReport}
        />
      )}

      {/* New Case Creation Modal */}
      {isNewCaseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <Stethoscope className="w-5 h-5 text-emerald-600" />
                <span>New Flock Health Consultation</span>
              </div>
              <button
                onClick={() => setIsNewCaseOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewCase} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Consultation Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bloody droppings in Broiler Shed 2"
                  value={newCaseTitle}
                  onChange={(e) => setNewCaseTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Target Farm (Optional)
                </label>
                <select
                  value={newCaseFarmId}
                  onChange={(e) => setNewCaseFarmId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="">-- General Agribusiness Consultation --</option>
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.location || "Main"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Flock Batch (Optional)
                </label>
                <select
                  value={newCaseFlockId}
                  onChange={(e) => setNewCaseFlockId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="">-- No specific flock --</option>
                  {flocks.map((flk) => (
                    <option key={flk.id} value={flk.id}>
                      {flk.batch_identifier} ({flk.bird_count} birds)
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewCaseOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md"
                >
                  Create & Launch Case
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
