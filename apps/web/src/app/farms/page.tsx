"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Modal } from "@/components/ui/Modal";
import { apiRequest } from "@/lib/api";
import { Farm } from "@/types";
import { Boxes, ChevronDown, ChevronRight, MapPin, Plus, Sparkles, Users } from "lucide-react";

export default function FarmsPage() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedFarms, setExpandedFarms] = useState<Record<string, boolean>>({});

  // Modals
  const [isFarmModalOpen, setIsFarmModalOpen] = useState(false);
  const [isShedModalOpen, setIsShedModalOpen] = useState(false);
  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [isFlockModalOpen, setIsFlockModalOpen] = useState(false);

  // Form states
  const [selectedFarmId, setSelectedFarmId] = useState("");
  const [selectedShedId, setSelectedShedId] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState("");

  const [newFarmName, setNewFarmName] = useState("");
  const [newFarmLocation, setNewFarmLocation] = useState("");

  const [newShedName, setNewShedName] = useState("");
  const [newSectionName, setNewSectionName] = useState("");

  const [flockBatchId, setFlockBatchId] = useState("");
  const [flockBirdCount, setFlockBirdCount] = useState(5000);
  const [flockNotes, setFlockNotes] = useState("");

  useEffect(() => {
    loadFarms();
  }, []);

  async function loadFarms() {
    try {
      const data = await apiRequest<Farm[]>("/farms/");
      setFarms(data);
      // Expand all by default
      const exp: Record<string, boolean> = {};
      data.forEach((f) => (exp[f.id] = true));
      setExpandedFarms(exp);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  function toggleFarm(farmId: string) {
    setExpandedFarms((prev) => ({ ...prev, [farmId]: !prev[farmId] }));
  }

  async function handleCreateFarm(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/farms/", {
        method: "POST",
        body: JSON.stringify({ name: newFarmName, location: newFarmLocation }),
      });
      setIsFarmModalOpen(false);
      setNewFarmName("");
      setNewFarmLocation("");
      await loadFarms();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleCreateShed(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest(`/farms/${selectedFarmId}/sheds`, {
        method: "POST",
        body: JSON.stringify({ name: newShedName, farm_id: selectedFarmId }),
      });
      setIsShedModalOpen(false);
      setNewShedName("");
      await loadFarms();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleCreateSection(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest(`/farms/sheds/${selectedShedId}/sections`, {
        method: "POST",
        body: JSON.stringify({ name: newSectionName, shed_id: selectedShedId }),
      });
      setIsSectionModalOpen(false);
      setNewSectionName("");
      await loadFarms();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleCreateFlock(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest(`/farms/sections/${selectedSectionId}/flocks`, {
        method: "POST",
        body: JSON.stringify({
          section_id: selectedSectionId,
          batch_identifier: flockBatchId,
          bird_count: flockBirdCount,
          initial_count: flockBirdCount,
          notes: flockNotes,
        }),
      });
      setIsFlockModalOpen(false);
      setFlockBatchId("");
      setFlockNotes("");
      await loadFarms();
    } catch (err: any) {
      alert(err.message);
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Farm & Flock Hierarchy Management</h1>
            <p className="text-sm text-slate-500 mt-1">
              Configure agribusiness organization: Company → Farms → Sheds → Sections → Active Flocks.
            </p>
          </div>
          <button
            onClick={() => setIsFarmModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-600 hover:bg-forest-700 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add New Farm
          </button>
        </div>

        {/* Hierarchy Tree */}
        <div className="space-y-4">
          {farms.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500">
              <Boxes className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-700">No farms registered yet</h3>
              <p className="text-xs text-slate-400 mt-1">Create your first poultry farm to begin configuring sheds and flocks.</p>
            </div>
          ) : (
            farms.map((farm) => (
              <div key={farm.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                {/* Farm Header */}
                <div
                  onClick={() => toggleFarm(farm.id)}
                  className="p-5 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 border-b border-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {expandedFarms[farm.id] ? (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-5 h-5 text-slate-400" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-base">{farm.name}</span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-forest-50 text-forest-700 border border-forest-200">
                          {farm.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {farm.location || "Unspecified location"} • {farm.sheds?.length || 0} Sheds
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedFarmId(farm.id);
                      setIsShedModalOpen(true);
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-white text-slate-700 font-medium transition"
                  >
                    + Add Shed
                  </button>
                </div>

                {/* Sheds & Sections */}
                {expandedFarms[farm.id] && (
                  <div className="p-5 bg-slate-50/40 space-y-4">
                    {farm.sheds?.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No sheds added to this farm yet.</p>
                    ) : (
                      farm.sheds.map((shed) => (
                        <div key={shed.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-800 text-sm">{shed.name}</span>
                              <span className="text-[11px] text-slate-400">({shed.sections?.length || 0} Sections)</span>
                            </div>
                            <button
                              onClick={() => {
                                setSelectedShedId(shed.id);
                                setIsSectionModalOpen(true);
                              }}
                              className="text-xs px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 font-medium"
                            >
                              + Add Section
                            </button>
                          </div>

                          {/* Sections */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {shed.sections?.length === 0 ? (
                              <p className="text-xs text-slate-400 italic col-span-2">No sections defined yet.</p>
                            ) : (
                              shed.sections.map((sec) => (
                                <div key={sec.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60">
                                  <div className="flex items-center justify-between">
                                    <span className="font-semibold text-slate-900 text-xs">{sec.name}</span>
                                    <button
                                      onClick={() => {
                                        setSelectedSectionId(sec.id);
                                        setIsFlockModalOpen(true);
                                      }}
                                      className="text-[11px] text-forest-700 hover:text-forest-800 font-medium"
                                    >
                                      + Place Flock
                                    </button>
                                  </div>

                                  {/* Flocks in Section */}
                                  <div className="mt-2 space-y-1">
                                    {sec.flocks?.length === 0 ? (
                                      <p className="text-[11px] text-slate-400">No active flock in this section.</p>
                                    ) : (
                                      sec.flocks.map((flk) => (
                                        <div
                                          key={flk.id}
                                          className="text-xs p-2 rounded bg-white border border-slate-100 shadow-2xs flex items-center justify-between"
                                        >
                                          <div>
                                            <span className="font-bold text-slate-800">{flk.batch_identifier}</span>
                                            <span className="text-[11px] text-slate-500 block">
                                              Placed: {flk.placement_date}
                                            </span>
                                          </div>
                                          <div className="text-right">
                                            <span className="font-bold text-forest-700">{flk.bird_count.toLocaleString()}</span>
                                            <span className="text-[11px] text-slate-400 block">birds</span>
                                          </div>
                                        </div>
                                      ))
                                    )}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Farm Modal */}
      <Modal isOpen={isFarmModalOpen} onClose={() => setIsFarmModalOpen(false)} title="Create New Farm">
        <form onSubmit={handleCreateFarm} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Farm Name</label>
            <input
              type="text"
              required
              value={newFarmName}
              onChange={(e) => setNewFarmName(e.target.value)}
              placeholder="e.g. Sunny Pastures Farm"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-forest-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Location / Address</label>
            <input
              type="text"
              value={newFarmLocation}
              onChange={(e) => setNewFarmLocation(e.target.value)}
              placeholder="e.g. Plot 14, Agri Highway"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-forest-500"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold"
          >
            Create Farm
          </button>
        </form>
      </Modal>

      {/* Add Shed Modal */}
      <Modal isOpen={isShedModalOpen} onClose={() => setIsShedModalOpen(false)} title="Add Shed to Farm">
        <form onSubmit={handleCreateShed} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shed Name / Code</label>
            <input
              type="text"
              required
              value={newShedName}
              onChange={(e) => setNewShedName(e.target.value)}
              placeholder="e.g. Broiler Shed Alpha"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-forest-500"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold"
          >
            Create Shed
          </button>
        </form>
      </Modal>

      {/* Add Section Modal */}
      <Modal isOpen={isSectionModalOpen} onClose={() => setIsSectionModalOpen(false)} title="Add Section to Shed">
        <form onSubmit={handleCreateSection} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Section Name / Code</label>
            <input
              type="text"
              required
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              placeholder="e.g. Section 1 (East Wing)"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-forest-500"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold"
          >
            Create Section
          </button>
        </form>
      </Modal>

      {/* Add Flock Modal */}
      <Modal isOpen={isFlockModalOpen} onClose={() => setIsFlockModalOpen(false)} title="Place New Flock in Section">
        <form onSubmit={handleCreateFlock} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Flock / Batch Identifier</label>
            <input
              type="text"
              required
              value={flockBatchId}
              onChange={(e) => setFlockBatchId(e.target.value)}
              placeholder="e.g. FLK-2026-B02"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-forest-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bird Count</label>
            <input
              type="number"
              required
              value={flockBirdCount}
              onChange={(e) => setFlockBirdCount(parseInt(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-forest-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Operational Notes</label>
            <textarea
              value={flockNotes}
              onChange={(e) => setFlockNotes(e.target.value)}
              placeholder="Breed, vaccination status, placement notes..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-forest-500 text-xs"
              rows={3}
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold"
          >
            Confirm Flock Placement
          </button>
        </form>
      </Modal>
    </AppLayout>
  );
}
