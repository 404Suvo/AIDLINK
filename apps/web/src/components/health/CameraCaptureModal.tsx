"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, FlipHorizontal, RefreshCw, Upload, X, Check } from "lucide-react";

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (base64Image: string) => void;
}

export function CameraCaptureModal({ isOpen, onClose, onCapture }: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && !capturedImage) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, facingMode, capturedImage]);

  async function startCamera() {
    stopCamera();
    setErrorMessage(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Camera API is not supported in this browser. Please use the file upload option.");
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      setStream(mediaStream);
      setHasCameraPermission(true);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }
    } catch (err: any) {
      console.warn("Camera start warning:", err);
      setHasCameraPermission(false);
      setErrorMessage(
        err.name === "NotAllowedError" || err.name === "PermissionDeniedError"
          ? "Camera permission was denied. You can take a photo using the phone's file picker below."
          : (err.message || "Unable to access camera directly. Please upload a photo.")
      );
    }
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
  }

  function handleSnap() {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      setCapturedImage(dataUrl);

      // Mobile haptic feedback
      if (typeof window !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(50);
        } catch {
          // ignore
        }
      }
      stopCamera();
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setCapturedImage(result);
        stopCamera();
      }
    };
    reader.readAsDataURL(file);
  }

  function handleConfirm() {
    if (capturedImage) {
      onCapture(capturedImage);
      handleClose();
    }
  }

  function handleRetake() {
    setCapturedImage(null);
    startCamera();
  }

  function handleClose() {
    stopCamera();
    setCapturedImage(null);
    setErrorMessage(null);
    onClose();
  }

  function toggleFacingMode() {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800 text-white">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-base">Avian Visual Pathology Capture</h3>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder / Preview */}
        <div className="relative bg-black flex-1 min-h-[320px] max-h-[440px] flex items-center justify-center overflow-hidden">
          {capturedImage ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <img
                src={capturedImage}
                alt="Captured Pathology"
                className="max-h-[420px] w-full object-contain"
              />
              <div className="absolute top-3 left-3 bg-emerald-600/90 text-white text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1 shadow-md">
                <Check className="w-3.5 h-3.5" />
                Snapshot Ready
              </div>
            </div>
          ) : hasCameraPermission !== false ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {/* Targeting Overlay for Farmer */}
              <div className="absolute inset-8 border-2 border-dashed border-emerald-400/60 rounded-2xl pointer-events-none flex flex-col justify-between p-3">
                <span className="text-[11px] bg-slate-900/80 text-emerald-300 font-semibold px-2 py-0.5 rounded self-start">
                  Align bird, droppings, or lesion
                </span>
                <span className="text-[10px] bg-slate-900/80 text-slate-300 px-2 py-0.5 rounded self-end">
                  Ensure good lighting
                </span>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center text-slate-300 flex flex-col items-center gap-3">
              <div className="w-14 h-14 rounded-full bg-slate-800 flex items-center justify-center text-amber-400">
                <Camera className="w-7 h-7" />
              </div>
              <p className="text-sm font-medium">{errorMessage}</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-md transition"
              >
                <Upload className="w-4 h-4" />
                Take Photo or Choose File
              </button>
            </div>
          )}

          {/* Hidden Canvas for Frame Capture */}
          <canvas ref={canvasRef} className="hidden" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileInputChange}
            className="hidden"
          />
        </div>

        {/* Modal Controls Bar */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3">
          {capturedImage ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                className="flex-1 py-3 px-4 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition"
              >
                <RefreshCw className="w-4 h-4" />
                Retake
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 transition"
              >
                <Check className="w-4 h-4" />
                Attach Photo
              </button>
            </>
          ) : (
            <>
              {/* Upload Alternative */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-3 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
                title="Upload from device storage"
              >
                <Upload className="w-5 h-5" />
              </button>

              {/* Shutter Button */}
              <button
                type="button"
                onClick={handleSnap}
                disabled={hasCameraPermission === false}
                className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:bg-slate-700 disabled:border-slate-600 transition shadow-lg shadow-emerald-950/60"
                title="Capture Photo"
              >
                <div className="w-11 h-11 rounded-full bg-white/90" />
              </button>

              {/* Flip Camera Toggle */}
              <button
                type="button"
                onClick={toggleFacingMode}
                disabled={hasCameraPermission === false}
                className="p-3 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 disabled:opacity-40 transition"
                title="Switch front / rear camera"
              >
                <FlipHorizontal className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
