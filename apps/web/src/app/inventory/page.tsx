"use client";

import React, { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Modal } from "@/components/ui/Modal";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Dispatch, Farm, Flock, InventoryItem, InventoryLedger } from "@/types";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Package,
  Plus,
  Send,
  ShoppingBag,
  TrendingDown,
  Truck,
  Utensils,
} from "lucide-react";

export default function InventoryPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"stock" | "dispatches" | "receipts" | "consumption" | "ledger" | "discrepancies">("stock");

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [flocks, setFlocks] = useState<Flock[]>([]);
  const [ledger, setLedger] = useState<InventoryLedger[]>([]);
  const [discrepancies, setDiscrepancies] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isConsumptionModalOpen, setIsConsumptionModalOpen] = useState(false);

  // Form states
  const [selectedFarmFilter, setSelectedFarmFilter] = useState<string>("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemCategory, setNewItemCategory] = useState<"FEED" | "MEDICINE">("FEED");
  const [newItemUnit, setNewItemUnit] = useState("BAG_50KG");
  const [newItemInitialStock, setNewItemInitialStock] = useState(100);

  // Dispatch Form
  const [dispatchFarmId, setDispatchFarmId] = useState("");
  const [dispatchItemId, setDispatchItemId] = useState("");
  const [dispatchQuantity, setDispatchQuantity] = useState(10);
  const [dispatchNotes, setDispatchNotes] = useState("");

  // Receipt Form
  const [selectedDispatchForReceipt, setSelectedDispatchForReceipt] = useState<Dispatch | null>(null);
  const [receivedQuantity, setReceivedQuantity] = useState(0);
  const [receiptNotes, setReceiptNotes] = useState("");

  // Consumption Form
  const [consumptionFarmId, setConsumptionFarmId] = useState("");
  const [consumptionShedId, setConsumptionShedId] = useState("");
  const [consumptionSectionId, setConsumptionSectionId] = useState("");
  const [consumptionFlockId, setConsumptionFlockId] = useState("");
  const [consumptionItemId, setConsumptionItemId] = useState("");
  const [consumptionQty, setConsumptionQty] = useState(5);

  useEffect(() => {
    loadAllInventoryData();
  }, [selectedFarmFilter]);

  async function loadAllInventoryData() {
    try {
      const farmParam = selectedFarmFilter ? `?farm_id=${selectedFarmFilter}` : "";
      const [itData, dData, fData, flData, lData, discData] = await Promise.all([
        apiRequest<InventoryItem[]>(`/inventory/items${farmParam}`),
        apiRequest<Dispatch[]>("/inventory/dispatches"),
        apiRequest<Farm[]>("/farms/"),
        apiRequest<Flock[]>("/farms/flocks/all"),
        apiRequest<InventoryLedger[]>("/inventory/ledger"),
        apiRequest<any[]>("/inventory/discrepancies"),
      ]);
      setItems(itData);
      setDispatches(dData);
      setFarms(fData);
      setFlocks(flData);
      setLedger(lData);
      setDiscrepancies(discData);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/inventory/items", {
        method: "POST",
        body: JSON.stringify({
          category: newItemCategory,
          name: newItemName,
          unit: newItemUnit,
          reorder_threshold: 20.0,
          initial_stock: newItemInitialStock,
        }),
      });
      setIsItemModalOpen(false);
      setNewItemName("");
      await loadAllInventoryData();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleCreateDispatch(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/inventory/dispatches", {
        method: "POST",
        body: JSON.stringify({
          farm_id: dispatchFarmId,
          notes: dispatchNotes,
          items: [{ item_id: dispatchItemId, dispatched_quantity: dispatchQuantity }],
        }),
      });
      setIsDispatchModalOpen(false);
      setDispatchNotes("");
      await loadAllInventoryData();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleConfirmReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDispatchForReceipt) return;
    try {
      const firstItem = selectedDispatchForReceipt.items[0];
      await apiRequest("/inventory/receipts", {
        method: "POST",
        body: JSON.stringify({
          dispatch_id: selectedDispatchForReceipt.id,
          notes: receiptNotes,
          items: [
            {
              item_id: firstItem.item_id,
              received_quantity: receivedQuantity,
              notes: receiptNotes,
            },
          ],
        }),
      });
      setIsReceiptModalOpen(false);
      setSelectedDispatchForReceipt(null);
      setReceiptNotes("");
      await loadAllInventoryData();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleRecordConsumption(e: React.FormEvent) {
    e.preventDefault();
    try {
      const selectedItem = items.find((i) => i.id === consumptionItemId);
      await apiRequest("/inventory/consumption", {
        method: "POST",
        body: JSON.stringify({
          farm_id: consumptionFarmId,
          shed_id: consumptionShedId || "shed-1",
          section_id: consumptionSectionId || "section-1",
          flock_id: consumptionFlockId,
          item_id: consumptionItemId,
          quantity: consumptionQty,
          unit: selectedItem?.unit || "BAG_50KG",
        }),
      });
      setIsConsumptionModalOpen(false);
      await loadAllInventoryData();
    } catch (err: any) {
      alert(err.message);
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Feed & Medicine Supply Traceability</h1>
            <p className="text-sm text-slate-500 mt-1">
              End-to-end supply custody: Company Warehouse → In-Transit Dispatch → Farm Receipt → Flock Consumption → Immutable Ledger.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsDispatchModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-600 hover:bg-forest-700 text-white text-sm font-semibold shadow-sm transition"
            >
              <Send className="w-4 h-4" />
              Create Supply Dispatch
            </button>
            <button
              onClick={() => setIsConsumptionModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold shadow-sm transition"
            >
              <Utensils className="w-4 h-4" />
              Log Daily Consumption
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setActiveTab("stock")}
            className={`pb-3 px-3 transition-colors border-b-2 flex items-center gap-1.5 ${
              activeTab === "stock"
                ? "border-forest-600 text-forest-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            Stock Inventory ({items.length})
          </button>
          <button
            onClick={() => setActiveTab("dispatches")}
            className={`pb-3 px-3 transition-colors border-b-2 flex items-center gap-1.5 ${
              activeTab === "dispatches"
                ? "border-forest-600 text-forest-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Truck className="w-4 h-4" />
            Dispatches ({dispatches.length})
          </button>
          <button
            onClick={() => setActiveTab("discrepancies")}
            className={`pb-3 px-3 transition-colors border-b-2 flex items-center gap-1.5 ${
              activeTab === "discrepancies"
                ? "border-rose-600 text-rose-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            Discrepancies ({discrepancies.length})
          </button>
          <button
            onClick={() => setActiveTab("ledger")}
            className={`pb-3 px-3 transition-colors border-b-2 flex items-center gap-1.5 ${
              activeTab === "ledger"
                ? "border-forest-600 text-forest-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Immutable Ledger ({ledger.length})
          </button>
        </div>

        {/* TAB 1: STOCK INVENTORY */}
        {activeTab === "stock" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 text-xs">
                <span className="text-slate-500 font-medium">Location Scope:</span>
                <select
                  value={selectedFarmFilter}
                  onChange={(e) => setSelectedFarmFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Company Central Warehouse</option>
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} (Farm Stock)
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => setIsItemModalOpen(true)}
                className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-white text-slate-700 font-semibold shadow-2xs"
              >
                + Register New Item
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Category</th>
                    <th className="px-5 py-3 font-semibold">Item Name</th>
                    <th className="px-5 py-3 font-semibold">Unit</th>
                    <th className="px-5 py-3 font-semibold">Available Stock</th>
                    <th className="px-5 py-3 font-semibold">Reorder Limit</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => (
                    <tr key={it.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                            it.category === "FEED"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {it.category}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-bold text-slate-900">{it.name}</td>
                      <td className="px-5 py-3.5 font-mono text-slate-600">{it.unit}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`font-extrabold text-sm ${
                            it.available_stock <= it.reorder_threshold
                              ? "text-rose-600 font-black"
                              : "text-slate-900"
                          }`}
                        >
                          {it.available_stock.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-500">{it.reorder_threshold}</td>
                      <td className="px-5 py-3.5">
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: DISPATCHES */}
        {activeTab === "dispatches" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
              <h2 className="font-bold text-slate-800 text-sm">Dispatched Supplies</h2>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Dispatch Number</th>
                  <th className="px-5 py-3 font-semibold">Destination Farm</th>
                  <th className="px-5 py-3 font-semibold">Dispatched Quantity</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Dispatched At</th>
                  <th className="px-5 py-3 font-semibold text-right">Farmer Confirmation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dispatches.map((disp) => {
                  const targetFarm = farms.find((f) => f.id === disp.farm_id);
                  const totalQty = disp.items?.reduce((acc, i) => acc + i.dispatched_quantity, 0) || 0;
                  return (
                    <tr key={disp.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono font-bold text-slate-900">{disp.dispatch_number}</td>
                      <td className="px-5 py-3.5 text-slate-800 font-semibold">{targetFarm?.name || disp.farm_id}</td>
                      <td className="px-5 py-3.5 font-extrabold text-slate-900">{totalQty} units</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                            disp.status === "RECEIVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : disp.status === "DISCREPANCY_REVIEW"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {disp.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 font-mono text-[11px]">
                        {new Date(disp.dispatched_at).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {disp.status === "DISPATCHED" && (
                          <button
                            onClick={() => {
                              setSelectedDispatchForReceipt(disp);
                              setReceivedQuantity(totalQty);
                              setIsReceiptModalOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition"
                          >
                            Confirm Receipt
                          </button>
                        )}
                        {disp.status === "RECEIVED" && (
                          <span className="text-xs text-emerald-700 font-semibold flex items-center justify-end gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirmed Intact
                          </span>
                        )}
                        {disp.status === "DISCREPANCY_REVIEW" && (
                          <span className="text-xs text-rose-700 font-semibold flex items-center justify-end gap-1">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Discrepancy Logged
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: DISCREPANCIES */}
        {activeTab === "discrepancies" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-rose-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <h2 className="font-bold text-slate-900 text-sm">Outstanding Supply Discrepancies ({discrepancies.length})</h2>
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Item Name</th>
                  <th className="px-5 py-3 font-semibold">Dispatched</th>
                  <th className="px-5 py-3 font-semibold">Received</th>
                  <th className="px-5 py-3 font-semibold">Discrepancy Delta</th>
                  <th className="px-5 py-3 font-semibold">Discrepancy Notes</th>
                  <th className="px-5 py-3 font-semibold">Recorded Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {discrepancies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                      No supply discrepancies reported. All farm receipts match dispatched quantities.
                    </td>
                  </tr>
                ) : (
                  discrepancies.map((disc) => (
                    <tr key={disc.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-bold text-slate-900">{disc.item_name}</td>
                      <td className="px-5 py-3 font-semibold text-slate-700">
                        {disc.dispatched_quantity} {disc.unit}
                      </td>
                      <td className="px-5 py-3 font-semibold text-slate-700">
                        {disc.received_quantity} {disc.unit}
                      </td>
                      <td className="px-5 py-3">
                        <span className="font-extrabold text-rose-600">
                          {disc.discrepancy_quantity > 0 ? `+${disc.discrepancy_quantity}` : disc.discrepancy_quantity}{" "}
                          {disc.unit}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600 italic">{disc.notes || "No notes"}</td>
                      <td className="px-5 py-3 text-slate-400 font-mono">
                        {new Date(disc.recorded_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: IMMUTABLE LEDGER */}
        {activeTab === "ledger" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900 text-sm">Append-Only Stock Movement Ledger</h2>
                <p className="text-[11px] text-slate-500">
                  Every intake, dispatch, receipt, and daily consumption creates an immutable signed transaction delta.
                </p>
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Timestamp (UTC)</th>
                  <th className="px-5 py-3 font-semibold">Transaction Type</th>
                  <th className="px-5 py-3 font-semibold">Item ID</th>
                  <th className="px-5 py-3 font-semibold">Stock Delta</th>
                  <th className="px-5 py-3 font-semibold">Reason / Audit Trail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-5 py-2.5 font-mono text-slate-500">
                      {new Date(row.timestamp).toISOString()}
                    </td>
                    <td className="px-5 py-2.5 font-semibold text-slate-800">{row.transaction_type}</td>
                    <td className="px-5 py-2.5 font-mono text-slate-600 text-[11px]">{row.item_id.slice(0, 8)}...</td>
                    <td className="px-5 py-2.5 font-bold">
                      <span className={row.quantity_delta >= 0 ? "text-emerald-700" : "text-rose-700"}>
                        {row.quantity_delta >= 0 ? `+${row.quantity_delta}` : row.quantity_delta}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-slate-600">{row.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Register Item Modal */}
      <Modal isOpen={isItemModalOpen} onClose={() => setIsItemModalOpen(false)} title="Register New Inventory Item">
        <form onSubmit={handleCreateItem} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Item Category</label>
            <select
              value={newItemCategory}
              onChange={(e: any) => setNewItemCategory(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="FEED">FEED (Broiler Starter, Grower, Layer Mash)</option>
              <option value="MEDICINE">MEDICINE (Vaccines, Antibiotics, Electrolytes)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Item Name</label>
            <input
              type="text"
              required
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              placeholder="e.g. Broiler Finisher Pellets"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Packaging Unit</label>
            <select
              value={newItemUnit}
              onChange={(e) => setNewItemUnit(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="BAG_50KG">BAG_50KG</option>
              <option value="KG">KG</option>
              <option value="DOSE">DOSE</option>
              <option value="LITER">LITER</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Central Stock</label>
            <input
              type="number"
              value={newItemInitialStock}
              onChange={(e) => setNewItemInitialStock(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold text-xs"
          >
            Register Item in Ledger
          </button>
        </form>
      </Modal>

      {/* Create Dispatch Modal */}
      <Modal isOpen={isDispatchModalOpen} onClose={() => setIsDispatchModalOpen(false)} title="Create Supply Dispatch">
        <form onSubmit={handleCreateDispatch} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Destination Farm</label>
            <select
              required
              value={dispatchFarmId}
              onChange={(e) => setDispatchFarmId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="">Select Farm...</option>
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Inventory Item</label>
            <select
              required
              value={dispatchItemId}
              onChange={(e) => setDispatchItemId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="">Select Supply Item...</option>
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} (Warehouse Available: {it.available_stock} {it.unit})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Dispatch Quantity</label>
            <input
              type="number"
              required
              value={dispatchQuantity}
              onChange={(e) => setDispatchQuantity(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Notes</label>
            <input
              type="text"
              value={dispatchNotes}
              onChange={(e) => setDispatchNotes(e.target.value)}
              placeholder="e.g. Standard weekly flock feeding supply"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-forest-600 hover:bg-forest-700 text-white font-semibold text-xs"
          >
            Authorize & Dispatch Supply
          </button>
        </form>
      </Modal>

      {/* Confirm Receipt Modal */}
      <Modal isOpen={isReceiptModalOpen} onClose={() => setIsReceiptModalOpen(false)} title="Farmer Receipt Confirmation">
        <form onSubmit={handleConfirmReceipt} className="space-y-4 text-sm">
          <p className="text-xs text-slate-600">
            Confirm actual supplies physically received at the farm. If actual quantities differ from dispatched, record the
            actual count below to log a discrepancy.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Received Quantity</label>
            <input
              type="number"
              required
              value={receivedQuantity}
              onChange={(e) => setReceivedQuantity(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Condition & Discrepancy Notes</label>
            <textarea
              value={receiptNotes}
              onChange={(e) => setReceiptNotes(e.target.value)}
              placeholder="e.g. 1 bag damaged or shortfall of 2 units in transit..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              rows={2}
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
          >
            Confirm Receipt into Farm Stock
          </button>
        </form>
      </Modal>

      {/* Log Daily Consumption Modal */}
      <Modal isOpen={isConsumptionModalOpen} onClose={() => setIsConsumptionModalOpen(false)} title="Log Daily Flock Consumption">
        <form onSubmit={handleRecordConsumption} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Farm</label>
            <select
              required
              value={consumptionFarmId}
              onChange={(e) => setConsumptionFarmId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="">Select Farm...</option>
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Target Flock</label>
            <select
              required
              value={consumptionFlockId}
              onChange={(e) => setConsumptionFlockId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="">Select Flock...</option>
              {flocks.map((flk) => (
                <option key={flk.id} value={flk.id}>
                  {flk.batch_identifier} ({flk.bird_count.toLocaleString()} birds)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Consumed Item</label>
            <select
              required
              value={consumptionItemId}
              onChange={(e) => setConsumptionItemId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="">Select Feed or Medicine...</option>
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} ({it.unit})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Consumed Quantity</label>
            <input
              type="number"
              required
              value={consumptionQty}
              onChange={(e) => setConsumptionQty(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs"
          >
            Record Consumption in Ledger
          </button>
        </form>
      </Modal>
    </AppLayout>
  );
}
