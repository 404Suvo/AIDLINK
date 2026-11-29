"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { AlertCircle, Lock, Mail, Shield, Sparkles } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("admin@poultrycare.local");
  const [password, setPassword] = useState("DemoPass123!");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.message || "Failed to sign in. Please verify your credentials.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function setDemoCredentials(e: string, p: string) {
    setEmail(e);
    setPassword(p);
    setError(null);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 px-4 py-12 relative overflow-hidden">
      {/* Background glow effects */}
      <div className="absolute top-0 -left-4 w-72 h-72 bg-forest-600/20 rounded-full blur-3xl" />
      <div className="absolute bottom-0 -right-4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl" />

      <div className="max-w-md w-full relative z-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-forest-600 text-white shadow-xl shadow-forest-900/50 mb-4 font-bold text-2xl">
            PC
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">PoultryCare</h1>
          <p className="text-sm text-slate-400 mt-2">
            Smart Poultry Farm & IoT Monitoring Platform
          </p>
        </div>

        <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-800/20 p-8">
          <h2 className="text-xl font-bold text-slate-800 mb-6">Sign In to Operations Portal</h2>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-sm text-rose-700">
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-500 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="user@poultrycare.local"
                  className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-forest-500 focus:border-transparent text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Password
              </label>
              <div className="relative">
                <Lock className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••••••"
                  className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-forest-500 focus:border-transparent text-sm text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 rounded-xl bg-forest-600 hover:bg-forest-700 disabled:bg-slate-400 text-white font-semibold text-sm shadow-md transition-colors flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Signing In...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          {/* Quick Demo Credentials Switcher */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
              <Sparkles className="w-4 h-4 text-forest-600" />
              Quick Demo Accounts
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDemoCredentials("admin@poultrycare.local", "DemoPass123!")}
                className="p-2.5 text-left rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-colors"
              >
                <div className="font-semibold text-slate-800">Company Admin</div>
                <div className="text-[11px] text-slate-500">Sarah Jenkins</div>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials("farmer@poultrycare.local", "DemoPass123!")}
                className="p-2.5 text-left rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 transition-colors"
              >
                <div className="font-semibold text-slate-800">Farmer User</div>
                <div className="text-[11px] text-slate-500">Robert Miller</div>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials("staff@poultrycare.local", "DemoPass123!")}
                className="p-2.5 text-left rounded-lg border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-colors"
              >
                <div className="font-semibold text-slate-800">Operations Staff</div>
                <div className="text-[11px] text-slate-500">Marcus Vance</div>
              </button>
              <button
                type="button"
                onClick={() => setDemoCredentials("superadmin@poultrycare.local", "AdminPass123!")}
                className="p-2.5 text-left rounded-lg border border-slate-200 hover:border-purple-400 hover:bg-purple-50/50 transition-colors"
              >
                <div className="font-semibold text-slate-800">Platform Admin</div>
                <div className="text-[11px] text-slate-500">Super Administrator</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
