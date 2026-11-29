"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import {
  Activity,
  AlertTriangle,
  Boxes,
  Cpu,
  FileText,
  Gauge,
  Home,
  Sliders,
  Sparkles,
  Stethoscope,
  Users,
} from "lucide-react";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
}

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  const navigation: NavItem[] = [
    { name: "Main Dashboard", href: "/dashboard", icon: Home },
    { name: "AI Health Assistant", href: "/health", icon: Stethoscope },
    { name: "Farm Management", href: "/farms", icon: Boxes },
    { name: "Environmental Monitoring", href: "/monitoring", icon: Activity },
    { name: "Sensor Showcase", href: "/showcase", icon: Sparkles },
    { name: "Alerts Console", href: "/alerts", icon: AlertTriangle },
    { name: "Inventory & Supplies", href: "/inventory", icon: Gauge },
    { name: "Hardware & Devices", href: "/devices", icon: Cpu },
    { name: "Threshold Config", href: "/thresholds", icon: Sliders, roles: ["SUPER_ADMIN", "COMPANY_ADMIN"] },
    { name: "User Management", href: "/users", icon: Users, roles: ["SUPER_ADMIN", "COMPANY_ADMIN"] },
    { name: "Audit Trail", href: "/audit", icon: FileText, roles: ["SUPER_ADMIN", "COMPANY_ADMIN"] },
  ];

  const filteredNav = navigation.filter((item) => {
    if (!item.roles) return true;
    if (!user) return false;
    return item.roles.includes(user.role);
  });

  return (
    <aside className="hidden md:flex w-64 bg-slate-900 text-slate-300 flex-col shrink-0 min-h-[calc(100vh-4rem)] border-r border-slate-800">
      <div className="p-4 border-b border-slate-800">
        <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
          Operations & Control
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {filteredNav.map((item) => {
          const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? "bg-forest-600 text-white shadow-sm font-semibold"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? "text-white" : "text-slate-400"}`} />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Mosquitto Broker: Connected</span>
        </div>
        <div className="mt-1 text-[11px] text-slate-500">v1.0.0 Production Prototype</div>
      </div>
    </aside>
  );
}
