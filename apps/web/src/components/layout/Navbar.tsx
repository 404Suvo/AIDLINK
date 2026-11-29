"use client";

import React from "react";
import { useAuth } from "@/lib/auth-context";
import { UserRole } from "@/types";
import { LogOut, Shield, User as UserIcon } from "lucide-react";

export function Navbar() {
  const { user, logout, switchDemoRole } = useAuth();

  const roleLabels: Record<UserRole, { label: string; color: string }> = {
    SUPER_ADMIN: { label: "Super Admin", color: "bg-purple-100 text-purple-800 border-purple-300" },
    COMPANY_ADMIN: { label: "Company Admin", color: "bg-blue-100 text-blue-800 border-blue-300" },
    COMPANY_STAFF: { label: "Operations Staff", color: "bg-emerald-100 text-emerald-800 border-emerald-300" },
    FARMER: { label: "Assigned Farmer", color: "bg-amber-100 text-amber-800 border-amber-300" },
  };

  const currentRole = user?.role ? roleLabels[user.role] : null;

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-6 bg-white border-b border-slate-200 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-forest-700 text-white shadow-md font-bold text-lg">
          PC
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-slate-900 tracking-tight">PoultryCare</span>
            <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-forest-100 text-forest-800 border border-forest-200">
              Smart IoT Platform
            </span>
          </div>
          <p className="text-xs text-slate-500">Agribusiness Operations & Real-time Telemetry</p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {/* Quick Demo Role Switcher */}
        <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 bg-slate-100 rounded-lg border border-slate-200 text-xs">
          <span className="font-semibold text-slate-600 flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-slate-500" />
            Switch Demo Role:
          </span>
          <button
            onClick={() => switchDemoRole("SUPER_ADMIN")}
            className={`px-2 py-0.5 rounded transition ${user?.role === "SUPER_ADMIN" ? "bg-purple-600 text-white font-bold" : "text-slate-700 hover:bg-white"}`}
          >
            SuperAdmin
          </button>
          <button
            onClick={() => switchDemoRole("COMPANY_ADMIN")}
            className={`px-2 py-0.5 rounded transition ${user?.role === "COMPANY_ADMIN" ? "bg-blue-600 text-white font-bold" : "text-slate-700 hover:bg-white"}`}
          >
            CompanyAdmin
          </button>
          <button
            onClick={() => switchDemoRole("COMPANY_STAFF")}
            className={`px-2 py-0.5 rounded transition ${user?.role === "COMPANY_STAFF" ? "bg-emerald-600 text-white font-bold" : "text-slate-700 hover:bg-white"}`}
          >
            Staff
          </button>
          <button
            onClick={() => switchDemoRole("FARMER")}
            className={`px-2 py-0.5 rounded transition ${user?.role === "FARMER" ? "bg-amber-600 text-white font-bold" : "text-slate-700 hover:bg-white"}`}
          >
            Farmer
          </button>
        </div>

        {/* User Profile */}
        {user && (
          <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
            <div className="text-right">
              <div className="text-sm font-semibold text-slate-800 leading-tight">{user.full_name}</div>
              {currentRole && (
                <span className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[11px] font-medium border ${currentRole.color}`}>
                  {currentRole.label}
                </span>
              )}
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
