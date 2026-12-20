import React, { useEffect, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { backendFetch } from "../api/client";
import { translate } from "../i18n";
const RULE_TYPES = ["Legal Metrology", "FSSAI", "Product Safety"];

const RATE_COLORS = {
  green: "#34d399",
  amber: "#fbbf24",
  red: "#fb7185",
};

function markerColor(rate) {
  if (rate < 20) return RATE_COLORS.green;
  if (rate <= 50) return RATE_COLORS.amber;
  return RATE_COLORS.red;
}

async function readJson(path) {
  const response = await backendFetch(path);
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The dashboard data could not be loaded.");
  }
  return payload;
}

function ViolationBars({ title, rows, labelKey }) {
  const largestCount = Math.max(1, ...rows.map((row) => row.violation_count));

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <h2 className="text-sm font-extrabold text-slate-100">{title}</h2>
      {rows.length ? (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li key={row[labelKey]}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-semibold text-slate-300">{row[labelKey]}</span>
                <span className="shrink-0 font-bold text-slate-400">{row.violation_count}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400"
                  style={{ width: `${(row.violation_count / largestCount) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-xs text-slate-500">No violations match these filters.</p>
      )}
    </section>
  );
}

export default function HeatMapDashboard({ language = "en" }) {
  const t = (message) => translate(language, message);
  const [stores, setStores] = useState([]);
  const [summary, setSummary] = useState({
    total_audits: 0,
    total_violations: 0,
    by_brand: [],
    by_rule_type: [],
  });
  const [brandOptions, setBrandOptions] = useState([]);
  const [filters, setFilters] = useState({
    brand: "",
    rule_type: "",
    start_date: "",
    end_date: "",
  });
  const [district, setDistrict] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    readJson("/api/dashboard/stores")
      .then((data) => {
        if (active) setStores(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Store locations could not be loaded.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) query.set(key, value);
    });
    setLoading(true);
    setError("");

    readJson(`/api/dashboard/summary?${query.toString()}`)
      .then((data) => {
        if (!active) return;
        setSummary(data);
        if (!filters.brand) {
          setBrandOptions(data.by_brand.map((item) => item.brand));
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Dashboard summary could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters]);

  const districts = [...new Set(stores.map((store) => store.district).filter(Boolean))].sort();
  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const downloadDistrictCsv = async () => {
    setExporting(true);
    setError("");
    try {
      const query = new URLSearchParams();
      if (district) query.set("district", district);
      const response = await backendFetch(`/api/dashboard/export?${query.toString()}`);
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload.detail || "The district CSV could not be downloaded.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = district
        ? `satyalabel-${district.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-audits.csv`
        : "satyalabel-audits.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError) {
      setError(requestError.message || "The district CSV could not be downloaded.");
    } finally {
      setExporting(false);
    }
  };

  const districtStores = district
    ? stores.filter((store) => store.district === district)
    : stores;
  const mappedStores = districtStores.filter(
    (store) => Number.isFinite(store.lat) && Number.isFinite(store.lng),
  );

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-400">
            {t("Inspector analytics")}
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
            {t("Compliance heat map")}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {t("Store audit patterns across Andhra Pradesh.")}
          </p>
        </div>
        <button
          type="button"
          onClick={downloadDistrictCsv}
          disabled={exporting}
          className="min-h-11 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-xs font-extrabold text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-wait disabled:opacity-60"
        >
          {t(exporting ? "Preparing CSV..." : "Download District CSV")}
        </button>
      </div>

      <section className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="dashboard-brand" className="mb-1.5 block text-xs font-bold text-slate-300">
            {t("Brand")}
          </label>
          <select
            id="dashboard-brand"
            value={filters.brand}
            onChange={(event) => updateFilter("brand", event.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">{t("All brands")}</option>
            {brandOptions.map((brand) => (
              <option key={brand} value={brand}>{brand}</option>
            ))}
            {filters.brand && !brandOptions.includes(filters.brand) && (
              <option value={filters.brand}>{filters.brand}</option>
            )}
          </select>
        </div>
        <div>
          <label htmlFor="dashboard-rule-type" className="mb-1.5 block text-xs font-bold text-slate-300">
            {t("Rule Type")}
          </label>
          <select
            id="dashboard-rule-type"
            value={filters.rule_type}
            onChange={(event) => updateFilter("rule_type", event.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">{t("All rule types")}</option>
            {RULE_TYPES.map((ruleType) => (
              <option key={ruleType} value={ruleType}>{ruleType}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dashboard-start-date" className="mb-1.5 block text-xs font-bold text-slate-300">
            {t("From")}
          </label>
          <input
            id="dashboard-start-date"
            type="date"
            value={filters.start_date}
            onChange={(event) => updateFilter("start_date", event.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="dashboard-end-date" className="mb-1.5 block text-xs font-bold text-slate-300">
            {t("To")}
          </label>
          <input
            id="dashboard-end-date"
            type="date"
            value={filters.end_date}
            onChange={(event) => updateFilter("end_date", event.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="dashboard-district" className="mb-1.5 block text-xs font-bold text-slate-300">
            {t("CSV District")}
          </label>
          <select
            id="dashboard-district"
            value={district}
            onChange={(event) => setDistrict(event.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">{t("All districts")}</option>
            {districts.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-700/50 bg-rose-950/40 p-3 text-sm text-rose-200">
          {t(error)}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-bold text-slate-400">{t("Audits in current selection")}</p>
          <p className="mt-1 text-3xl font-black text-slate-100">
            {loading ? "—" : summary.total_audits.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-bold text-slate-400">{t("Violations in current selection")}</p>
          <p className="mt-1 text-3xl font-black text-rose-300">
            {loading ? "—" : summary.total_violations.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
          <h2 className="text-sm font-extrabold">{t("Store violation rate")}</h2>
          <div className="flex flex-wrap gap-3 text-[10px] font-bold text-slate-400">
            <span className="text-emerald-300">● &lt;20%</span>
            <span className="text-amber-300">● 20–50%</span>
            <span className="text-rose-300">● &gt;50%</span>
          </div>
        </div>
        <MapContainer
          center={[16.5, 81.2]}
          zoom={7}
          scrollWheelZoom
          aria-label={t("Store violation rate")}
          className="h-[380px] w-full sm:h-[480px]"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {mappedStores.map((store) => {
            const color = markerColor(store.violation_rate);
            return (
              <CircleMarker
                key={`${store.store_name}-${store.district}`}
                center={[store.lat, store.lng]}
                radius={Math.min(18, 8 + store.violation_rate / 10)}
                pathOptions={{ color, fillColor: color, fillOpacity: 0.75, weight: 2 }}
              >
                <Popup>
                  <div className="min-w-52 space-y-1 text-slate-900">
                    <p className="font-bold">{store.store_name}</p>
                    <p>{store.district} · {store.total_audits} audits</p>
                    <p>Violation rate: <strong>{store.violation_rate}%</strong></p>
                    {store.last_audit ? (
                      <div className="border-t border-slate-200 pt-1">
                        <p className="font-semibold">Last audit · {store.last_audit.risk_level}</p>
                        <p>{store.last_audit.product_name || "Product not recorded"} · Score {store.last_audit.compliance_score ?? "—"}</p>
                        <p>Brand: {store.last_audit.brand || "Unknown"}</p>
                        <p>Rules: {store.last_audit.violation_codes.join(", ") || "No violations"}</p>
                        <p>{store.last_audit.created_at ? new Date(store.last_audit.created_at).toLocaleString() : ""}</p>
                      </div>
                    ) : (
                      <p>No audits recorded.</p>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
        {!mappedStores.length && (
          <p className="p-4 text-center text-xs text-slate-400">No mapped stores are available for this district.</p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ViolationBars title="Violation counts by brand" rows={summary.by_brand} labelKey="brand" />
        <ViolationBars title="Violation counts by rule type" rows={summary.by_rule_type} labelKey="rule_type" />
      </div>
    </section>
  );
}
