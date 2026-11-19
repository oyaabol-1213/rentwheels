import { Children, useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errorMessage } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import { withMeta } from "../data/vehicleCatalog.js";
import { useAutoDismiss, useDocumentTitle } from "../hooks.js";
import PasswordInput from "../components/PasswordInput.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";

const EMPTY_ADMIN = { name: "", email: "", password: "", role: "staff" };
const EMPTY_VEHICLE = { name: "", type: "", category: "", price_per_day: "", status: "Available" };
const STATUS_OPTIONS = ["Available", "Limited", "Unavailable"];
const MAX_PHOTO_MB = 4;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Colors for the status pill (green = ready, amber = few left, grey = not rentable).
const STATUS_PILL = {
  Available: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  Limited: "bg-amber-100 text-amber-800 ring-amber-200",
  Unavailable: "bg-slate-200 text-slate-700 ring-slate-300",
};
// Buttons used in the Actions column to change a vehicle's status.
const STATUS_BUTTON = {
  Available: "hover:bg-emerald-100 hover:text-emerald-800",
  Limited: "hover:bg-amber-100 hover:text-amber-800",
  Unavailable: "hover:bg-slate-200 hover:text-slate-800",
};
const dash = (value) => (value === null || value === undefined || value === "" ? "—" : value);
const countBookingStatus = (bookings, status) => (bookings || []).filter((booking) => (
  status === "Pending" ? !booking.status || booking.status === status : booking.status === status
)).length;
const countPastDueBookings = (bookings, dateField, today) => (bookings || []).filter((booking) => (
  booking.status === "Confirmed"
  && booking[dateField]
  && booking[dateField].slice(0, 10) < today
)).length;
const tourPaymentLabel = (payment) => {
  if (!payment) return "No payment record";
  if (payment.status === "Verified") return `Verified · PHP ${Number(payment.amount_paid || 0).toFixed(2)} paid`;
  if (payment.status === "Submitted") return "Submitted · awaiting verification";
  if (payment.status === "Rejected") return "Rejected · receipt needs resubmission";
  if (payment.status === "Cancelled") return "Cancelled";
  return `${payment.status} · PHP ${Number(payment.deposit || 0).toFixed(2)} deposit due`;
};
const auditDetailLabel = (key) => key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const auditDetailValue = (value) => {
  if (Array.isArray(value)) return value.map(auditDetailValue).filter(Boolean).join(", ");
  if (value && typeof value === "object") {
    return Object.entries(value)
      .map(([key, nestedValue]) => {
        const formattedValue = auditDetailValue(nestedValue);
        return formattedValue ? `${auditDetailLabel(key)}: ${formattedValue}` : "";
      })
      .filter(Boolean)
      .join(", ");
  }
  return value === null || value === undefined || value === "" ? "" : String(value);
};
const formatAuditDetails = (details) => {
  if (!details) return "—";
  if (typeof details === "string") {
    try {
      return formatAuditDetails(JSON.parse(details));
    } catch {
      return details;
    }
  }
  if (Array.isArray(details)) return auditDetailValue(details) || "—";
  if (typeof details !== "object") return String(details);
  return auditDetailValue(details) || "—";
};
const inputClass = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition hover:border-slate-400 focus:border-orange-500 focus:ring-4 focus:ring-orange-100";

function Table({ title, headers, children, action, hidden = false }) {
  const rows = Children.toArray(children).filter(Boolean);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  return (
    <section hidden={hidden} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4"><h2 className="font-bold text-slate-950">{title}</h2>{action}</div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{headers.map((header) => <th className="px-4 py-3 font-semibold" key={header}>{header}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.length ? visibleRows : <tr><td className="px-4 py-8 text-center text-slate-500" colSpan={headers.length}>No records found.</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > pageSize && (
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
          <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, rows.length)} of {rows.length}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40">Previous</button>
            <button type="button" disabled={page === pageCount} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Cell({ children, className = "" }) {
  return <td className={`whitespace-nowrap px-4 py-3 text-slate-700 ${className}`}>{children}</td>;
}

function NotificationBadge({ count, label, tone }) {
  if (!count) return null;
  const dotColor = {
    pending: "bg-amber-500",
    verify: "bg-rose-500",
    operation: "bg-sky-500",
    overdue: "bg-violet-500",
  }[tone] || "bg-slate-500";

  return (
    <span title={`${count} ${label}`} aria-label={`${count} ${label}`} className="pointer-events-none absolute -right-2 -top-2 z-10 inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-full bg-white px-1.5 text-[10px] font-bold leading-none text-slate-700 shadow-sm ring-1 ring-slate-200">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dotColor}`} />
      {count}
    </span>
  );
}

function BookingTrendChart({ vehicleBookings = [], tourBookings = [] }) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    return {
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: date.toLocaleDateString(undefined, { month: "short" }),
    };
  });
  const series = months.map((month) => ({
    ...month,
    vehicles: vehicleBookings.filter((booking) => booking.created_at?.slice(0, 7) === month.key).length,
    tours: tourBookings.filter((booking) => booking.created_at?.slice(0, 7) === month.key).length,
  }));
  const peak = Math.max(0, ...series.map((month) => Math.max(month.vehicles, month.tours)));
  const yMax = Math.max(4, Math.ceil(peak / 4) * 4);
  const plot = { left: 42, right: 12, top: 16, bottom: 34, width: 720, height: 250 };
  const plotWidth = plot.width - plot.left - plot.right;
  const plotHeight = plot.height - plot.top - plot.bottom;
  const bandWidth = plotWidth / series.length;
  const barWidth = 22;
  const gap = 6;
  const totalBookings = series.reduce((sum, month) => sum + month.vehicles + month.tours, 0);
  const busiestMonth = series.reduce((busiest, month) =>
    month.vehicles + month.tours > busiest.vehicles + busiest.tours ? month : busiest, series[0]);

  return (
    <section aria-labelledby="booking-trend-title" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="booking-trend-title" className="text-lg font-bold text-slate-950">Booking trend</h2>
          <p className="mt-1 text-sm text-slate-500">Monthly vehicle and tour bookings over the last six months.</p>
        </div>
        <div className="text-right">
          <strong className="block text-2xl text-slate-950">{totalBookings}</strong>
          <span className="text-xs text-slate-500">bookings in this period</span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />Vehicle bookings</span>
        <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-sky-600" />Tour bookings</span>
        {totalBookings > 0 && <span className="text-slate-500">Busiest month: <strong className="text-slate-700">{busiestMonth.label}</strong> ({busiestMonth.vehicles + busiestMonth.tours})</span>}
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg className="min-w-[34rem] w-full" viewBox={`0 0 ${plot.width} ${plot.height}`} role="img" aria-label="Bar chart comparing monthly vehicle and tour bookings">
          <title>Monthly vehicle and tour booking counts</title>
          {[0, 1, 2, 3, 4].map((step) => {
            const value = yMax * step / 4;
            const y = plot.top + plotHeight - plotHeight * step / 4;
            return (
              <g key={step}>
                <line x1={plot.left} x2={plot.width - plot.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray={step === 0 ? undefined : "3 4"} />
                <text x={plot.left - 8} y={y + 4} textAnchor="end" fill="#64748b" fontSize="11">{value}</text>
              </g>
            );
          })}
          {series.map((month, index) => {
            const center = plot.left + bandWidth * (index + 0.5);
            const vehicleHeight = plotHeight * month.vehicles / yMax;
            const tourHeight = plotHeight * month.tours / yMax;
            return (
              <g key={month.key}>
                <rect x={center - gap / 2 - barWidth} y={plot.top + plotHeight - vehicleHeight} width={barWidth} height={vehicleHeight} rx="3" fill="#f97316">
                  <title>{month.label}: {month.vehicles} vehicle bookings</title>
                </rect>
                <rect x={center + gap / 2} y={plot.top + plotHeight - tourHeight} width={barWidth} height={tourHeight} rx="3" fill="#0284c7">
                  <title>{month.label}: {month.tours} tour bookings</title>
                </rect>
                <text x={center} y={plot.height - 8} textAnchor="middle" fill="#64748b" fontSize="11">{month.label}</text>
              </g>
            );
          })}
        </svg>
      </div>
      {totalBookings === 0 && <p className="mt-2 text-center text-sm text-slate-500">No bookings were created in the last six months.</p>}
    </section>
  );
}

function BookingStatus({ value, onChange }) {
  return (
    <select className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm transition hover:border-orange-400 focus:border-orange-500 focus:outline-none" value={value || "Pending"} onChange={(event) => onChange(event.target.value)}>
      {["Pending", "Confirmed", "Cancelled", "Completed"].map((status) => <option key={status}>{status}</option>)}
    </select>
  );
}

function ReviewStatus({ value, onChange }) {
  return (
    <select aria-label="Review approval status" className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm" value={value || "Pending"} onChange={(event) => onChange(event.target.value)}>
      {["Pending", "Approved", "Rejected"].map((status) => <option key={status}>{status}</option>)}
    </select>
  );
}

function ImagePreviewModal({ title, subtitle, src, alt, onClose }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/75 p-4"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="image-preview-title" className="w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id="image-preview-title" className="font-bold text-slate-950">{title}</h2>
              <p className="truncate text-sm text-slate-500">{subtitle}</p>
          </div>
          <button type="button" aria-label="Close image preview" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-2xl text-slate-600 hover:bg-slate-200">×</button>
        </header>
        <div className="grid min-h-64 max-h-[80vh] place-items-center overflow-auto bg-slate-100 p-4">
          {failed
            ? <p role="alert" className="text-sm text-rose-700">Could not load this image.</p>
            : <img className="max-h-[72vh] max-w-full rounded-lg object-contain shadow-sm" src={src} alt={alt} onError={() => setFailed(true)} />}
        </div>
      </section>
    </div>
  );
}

function StoreInspectionModal({ booking, stage, existing, busy, error, onClose, onSave }) {
  const [values, setValues] = useState(() => ({
    odometer_km: existing?.odometer_km ?? "",
    fuel_level: existing?.fuel_level ?? "Full",
    condition_notes: existing?.condition_notes ?? "",
    keys_confirmed: existing?.keys_confirmed ?? false,
    customer_acknowledged: existing?.customer_acknowledged ?? false,
  }));
  const pickup = stage === "pickup";

  function submit(event) {
    event.preventDefault();
    onSave({
      ...values,
      odometer_km: Number(values.odometer_km),
      stage,
      keys_confirmed: values.keys_confirmed ? "1" : "0",
      customer_acknowledged: values.customer_acknowledged ? "1" : "0",
    });
  }

  return (
    <div role="presentation" className="fixed inset-0 z-[130] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4" onClick={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="inspection-title" className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
        <h2 id="inspection-title" className="text-xl font-bold text-slate-950">{pickup ? "Vehicle handover checklist" : "Vehicle return checklist"}</h2>
        <p className="mt-1 text-sm text-slate-500">{booking.vehicle_name} · Booking #{booking.id}</p>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">Odometer (km)
              <input className={inputClass} type="number" min="0" max="2000000" required value={values.odometer_km} onChange={(event) => setValues((current) => ({ ...current, odometer_km: event.target.value }))} />
            </label>
            <label className="block text-sm font-medium text-slate-700">Fuel level
              <select className={inputClass} value={values.fuel_level} onChange={(event) => setValues((current) => ({ ...current, fuel_level: event.target.value }))}>
                {["Empty", "1/4", "1/2", "3/4", "Full"].map((level) => <option key={level}>{level}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700">Vehicle condition / notes
            <textarea className={`${inputClass} min-h-24`} maxLength={2000} value={values.condition_notes} onChange={(event) => setValues((current) => ({ ...current, condition_notes: event.target.value }))} placeholder="Record existing damage, returned condition, or other relevant notes." />
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input className="mt-1 accent-orange-600" type="checkbox" required checked={values.keys_confirmed} onChange={(event) => setValues((current) => ({ ...current, keys_confirmed: event.target.checked }))} />
            <span>{pickup ? "Vehicle keys handed to the customer" : "Vehicle keys received back from the customer"}</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input className="mt-1 accent-orange-600" type="checkbox" required checked={values.customer_acknowledged} onChange={(event) => setValues((current) => ({ ...current, customer_acknowledged: event.target.checked }))} />
            <span>Customer has reviewed and acknowledged this checklist.</span>
          </label>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button type="button" disabled={busy} onClick={onClose} className="rw-btn flex-1 rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={busy} className="rw-btn flex-1 rounded-full bg-orange-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save checklist"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CashReportModal({ booking, payment, busy, error, onClose, onSave }) {
  const [amount, setAmount] = useState(String(Number(payment.amount_due ?? 0)));
  const hasPreviousPayment = Number(payment.amount_paid) > 0 || payment.status === "Verified";
  const paymentChoices = hasPreviousPayment
    ? [{ value: Number(payment.amount_due), label: "Remaining balance" }]
    : [
      { value: Number(payment.deposit), label: "Deposit" },
      ...(Number(payment.deposit) === Number(payment.total)
        ? []
        : [{ value: Number(payment.total), label: "Pay in full" }]),
    ];

  function submit(event) {
    event.preventDefault();
    onSave(amount);
  }

  return (
    <div role="presentation" className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/75 p-4" onClick={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="cash-report-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h2 id="cash-report-title" className="text-xl font-bold text-slate-950">Record cash received</h2>
        <p className="mt-1 text-sm text-slate-500">{booking.customer_name} · {booking.vehicle_name}</p>
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">This records the cash as reported, not yet paid. An Admin must reconcile it before the balance is updated.</p>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium text-slate-700">Cash received
            {paymentChoices.length > 1
              ? <select className={`mt-1 ${inputClass}`} required value={amount} onChange={(event) => setAmount(event.target.value)}>
                {paymentChoices.map((choice) => <option key={choice.label} value={choice.value}>{choice.label} · PHP {choice.value.toFixed(2)}</option>)}
              </select>
              : <span className="mt-1 block rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm">PHP {paymentChoices[0]?.value.toFixed(2)} remaining balance</span>}
            <span className="mt-1 block text-xs text-slate-500">{paymentChoices.length > 1 ? "Choose the deposit or pay the full booking total." : "Only the remaining balance can be recorded."}</span>
          </label>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button type="button" disabled={busy} onClick={onClose} className="rw-btn flex-1 rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={busy} className="rw-btn flex-1 rounded-full bg-orange-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Record for reconciliation"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function AdminAccountModal({ onClose, onCreated }) {
  const [values, setValues] = useState(EMPTY_ADMIN);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useAutoDismiss(error, setError, "");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data: response } = await api.post("/admin/admins", values);
      onCreated(response.message);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose]);

  return (
    <div role="presentation" className="fixed inset-0 z-[130] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4" onClick={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="create-admin-title" className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="create-admin-title" className="text-xl font-bold text-slate-950">Create Admin or Staff account</h2>
            <p className="mt-1 text-sm text-slate-500">Choose an account role and set its sign-in password.</p>
          </div>
          <button type="button" aria-label="Close create account form" disabled={busy} onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xl text-slate-600 hover:bg-slate-200 disabled:opacity-50">×</button>
        </div>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium text-slate-700">Full name
            <input className={`mt-1 ${inputClass}`} required maxLength={150} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} />
          </label>
          <label className="block text-sm font-medium text-slate-700">Email
            <input className={`mt-1 ${inputClass}`} type="email" required maxLength={191} value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} />
          </label>
          <label className="block text-sm font-medium text-slate-700">Role
            <select className={`mt-1 ${inputClass}`} value={values.role} onChange={(event) => setValues({ ...values, role: event.target.value })}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">Password
            <PasswordInput className={`mt-1 ${inputClass}`} label="Password" autoComplete="new-password" minLength={6} required value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} />
          </label>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button type="button" disabled={busy} onClick={onClose} className="rw-btn flex-1 rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={busy} className="rw-btn flex-1 rounded-full bg-orange-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Creating…" : "Create account"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

// Admin panel: dashboard data, booking management, fleet management, and accounts.
export default function Admin() {
  useDocumentTitle("Admin Panel | RentWheels");
  const { user, loading, isAdmin, isSuperAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("dashboard");
  const [bookingTab, setBookingTab] = useState("vehicle");
  const [operationsTab, setOperationsTab] = useState("pickups");
  const [usersTab, setUsersTab] = useState("customers");
  const [transactionsTab, setTransactionsTab] = useState("vehicle");
  const [auditFilter, setAuditFilter] = useState("history");
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState(null);
  useAutoDismiss(notice, setNotice);
  const [showAdminAccountModal, setShowAdminAccountModal] = useState(false);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);
  const [vehicleDetails, setVehicleDetails] = useState([]);
  const [vehicleDetailsInput, setVehicleDetailsInput] = useState("");
  const [confirmingVehicle, setConfirmingVehicle] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [photo, setPhoto] = useState(null); // the chosen File
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoInputKey, setPhotoInputKey] = useState(0); // changing this empties the file box
  const [previewImage, setPreviewImage] = useState(null);
  const [inspectionForm, setInspectionForm] = useState(null);
  const [cashPayment, setCashPayment] = useState(null);
  const [savingOperation, setSavingOperation] = useState(false);
  const [operationsDate, setOperationsDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });

  const load = useCallback(async () => {
    try {
      const { data: dashboard } = await api.get("/admin/dashboard");
      setData(dashboard);
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error) });
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!isAdmin) {
      navigate("/", { replace: true });
      return;
    }
    load();
  }, [loading, isAdmin, load, navigate]);

  async function run(request, onSuccess) {
    try {
      const { data: response } = await request();
      setNotice({ type: "success", text: response.message });
      onSuccess?.();
      await load();
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error) });
    }
  }

  async function saveInspection(booking, values) {
    setSavingOperation(true);
    try {
      const { data: response } = await api.post(`/admin/vehicle-bookings/${booking.id}/inspection`, values);
      setNotice({ type: "success", text: response.message });
      setInspectionForm(null);
      await load();
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error) });
    } finally {
      setSavingOperation(false);
    }
  }

  async function reportCashPayment(booking, payment, amount) {
    setSavingOperation(true);
    try {
      const { data: response } = await api.post(`/admin/payments/${payment.id}/cash-report`, { amount_received: amount });
      setNotice({ type: "success", text: response.message });
      setCashPayment(null);
      await load();
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error) });
    } finally {
      setSavingOperation(false);
    }
  }

  async function updateBookingStatus(type, id, status) {
    await run(() => api.patch(`/admin/${type}-bookings/${id}/status`, { status }));
  }

  async function updatePaymentStatus(payment, status) {
    if (status === "Verified") {
      await run(() => api.patch(`/admin/payments/${payment.id}/verify`));
      return;
    }
    if (status === "Rejected") {
      const reason = window.prompt("Why is this payment being rejected?");
      if (!reason?.trim()) return;
      await run(() => api.patch(`/admin/payments/${payment.id}/reject`, { reason: reason.trim() }));
    }
  }

  async function updateReviewStatus(review, status) {
    await run(() => api.patch(`/admin/reviews/${review.id}/status`, { status }));
  }

  function exportTransactions() {
    const rows = (data?.payments || []).filter((payment) => payment.type === transactionsTab);
    const columns = ["reference", "transaction_reference", "type", "customer", "email", "description", "total", "deposit", "amount_paid", "amount_due", "gcash_reference", "status", "created_at"];
    const csv = [
      columns.join(","),
      ...rows.map((row) => columns.map((column) => `"${String(row[column] ?? "").replaceAll('"', '""')}"`).join(",")),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `rentwheels-${transactionsTab}-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      setNotice({ type: "error", text: "Please choose a JPG, PNG, or WEBP photo." });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
      setNotice({ type: "error", text: `The photo must be ${MAX_PHOTO_MB} MB or smaller.` });
      event.target.value = "";
      return;
    }
    setNotice(null);
    setPhoto(file);
  }

  function clearPhoto() {
    setPhoto(null);
    setPhotoInputKey((key) => key + 1);
  }

  // Show a small preview of the chosen photo, and free the memory when it changes.
  useEffect(() => {
    if (!photo) {
      setPhotoPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // Save vehicle data and the comma-separated detail chips to the fleet API.
  function addVehicle(event) {
    event.preventDefault();
    setNotice(null);
    setConfirmingVehicle(true);
  }

  function getVehicleDetailsValue() {
    return [...vehicleDetails, vehicleDetailsInput.trim()].filter(Boolean).join(", ");
  }

  // Submit the vehicle only after the admin confirms the details in the review dialog.
  async function confirmAddVehicle() {
    // A photo means the data is sent as a form (multipart), not plain JSON.
    const body = new FormData();
    Object.entries(vehicleForm).forEach(([key, value]) => body.append(key, value));
    body.append("details", getVehicleDetailsValue());
    if (photo) body.append("image", photo);
    setSavingVehicle(true);
    await run(() => api.post("/admin/vehicles", body), () => {
      setVehicleForm(EMPTY_VEHICLE);
      setVehicleDetails([]);
      setVehicleDetailsInput("");
      clearPhoto();
      setConfirmingVehicle(false);
    });
    setSavingVehicle(false);
  }

  // Turn each comma-delimited entry into a removable chip, including pasted text.
  function updateVehicleDetailsInput(value) {
    const parts = value.split(",");
    if (parts.length > 1) {
      const tags = parts.slice(0, -1).map((part) => part.trim()).filter(Boolean);
      setVehicleDetails((current) => [...current, ...tags]);
      setVehicleDetailsInput(parts[parts.length - 1].trimStart());
    } else {
      setVehicleDetailsInput(value);
    }
  }

  // Enter commits the current chip; Backspace removes the last chip when input is empty.
  function handleVehicleDetailsKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      const tag = vehicleDetailsInput.trim();
      if (tag) setVehicleDetails((current) => [...current, tag]);
      setVehicleDetailsInput("");
    } else if (event.key === "Backspace" && !vehicleDetailsInput && vehicleDetails.length) {
      setVehicleDetails((current) => current.slice(0, -1));
    }
  }

  function setVehicleStatus(vehicle, status) {
    if (vehicle.status === status) return;
    run(() => api.patch(`/admin/vehicles/${vehicle.id}/status`, { status }));
  }

  async function logoutAdmin() {
    await logout();
    navigate("/");
  }

  if (!user || !isAdmin) return null;

  const stats = data?.stats;
  const now = new Date();
  const actualToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const vehicleBookings = data?.vehicle_bookings || [];
  const tourBookings = data?.tour_bookings || [];
  const payments = data?.payments || [];
  const pendingTourBookings = tourBookings.filter((booking) => !booking.status || booking.status === "Pending");
  const vehiclePendingCount = countBookingStatus(vehicleBookings, "Pending");
  const tourPendingCount = countBookingStatus(tourBookings, "Pending");
  const vehiclePastDueCount = countPastDueBookings(vehicleBookings, "return_date", actualToday);
  const tourPastDueCount = countPastDueBookings(tourBookings, "tour_date", actualToday);
  const vehiclePaymentsToVerify = payments.filter((payment) => payment.type === "vehicle" && payment.status === "Submitted").length;
  const tourPaymentsToVerify = payments.filter((payment) => payment.type === "tour" && payment.status === "Submitted").length;
  const totalPaymentsToVerify = vehiclePaymentsToVerify + tourPaymentsToVerify;
  const vehiclesForDate = vehicleBookings.filter((booking) => booking.status === "Confirmed");
  const pickupsForDate = vehiclesForDate.filter((booking) => booking.pickup_date?.slice(0, 10) === operationsDate);
  const returnsForDate = vehiclesForDate.filter((booking) => booking.return_date?.slice(0, 10) === operationsDate);
  const getInspection = (booking, stage) => booking.inspections?.find((inspection) => inspection.stage === stage);
  const pickupTasksPending = pickupsForDate.filter((booking) => !getInspection(booking, "pickup")).length;
  const returnTasksPending = returnsForDate.filter((booking) => getInspection(booking, "pickup") && !getInspection(booking, "return")).length;
  const operationsTasksPending = pickupTasksPending + returnTasksPending;
  const getVehiclePayment = (booking) => data?.payments?.find((payment) => payment.type === "vehicle" && Number(payment.booking_id) === Number(booking.id));
  const getTourPayment = (booking) => data?.payments?.find((payment) => payment.type === "tour" && Number(payment.booking_id) === Number(booking.id));
  const auditLogs = (data?.audit_logs || []).filter((entry) => {
    if (auditFilter === "history") return true;
    if (auditFilter === "booking") return entry.action.includes("booking");
    return entry.action.includes("payment");
  });
  const sections = [
    ["dashboard", "Dashboard"],
    ["reports", "Reports & Transactions"],
    ["operations", "Store Operations"],
    ["bookings", "Booking Management"],
    ...(isSuperAdmin ? [["users", "User Account Management"], ["vehicles", "Vehicle Management"], ["audit", "Audit Logs"]] : []),
  ];

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link className="flex items-center gap-3" to="/">
            <img className="h-11 w-11 object-contain brightness-0 invert" src="/needs/carIcon-removebg-preview.png" alt="RentWheels logo" />
            <span><strong className="block font-bold">RentWheels Admin</strong><small className="text-xs text-slate-400">{isSuperAdmin ? "Admin dashboard" : "Staff dashboard"}</small></span>
          </Link>
          <div className="flex items-center gap-4 text-sm"><span className="hidden text-slate-300 sm:inline">Signed in as {user.name}</span><ThemeToggle /><Link className="hover:text-orange-300" to="/profile">Profile</Link><button type="button" className="font-semibold text-orange-300 hover:text-orange-200" onClick={logoutAdmin}>Log out</button></div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[90rem] gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:px-8">
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-3 shadow-sm lg:sticky lg:top-6">
          <p className="px-3 py-2 text-xs font-bold uppercase tracking-[0.18em] text-slate-400">{isSuperAdmin ? "Admin menu" : "Staff menu"}</p>
          <nav aria-label="Admin dashboard navigation" className="grid gap-1">
            {sections.map(([key, label]) => (
              <button key={key} type="button" aria-current={activeSection === key ? "page" : undefined} onClick={() => setActiveSection(key)} className={`relative flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${activeSection === key ? "bg-orange-50 text-orange-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>
                <span>{label}</span>
                <span className="flex items-center gap-1">
                  {key === "bookings" && <NotificationBadge count={vehiclePendingCount + tourPendingCount + vehiclePastDueCount + tourPastDueCount} label="pending or overdue bookings" tone="pending" />}
                  {key === "operations" && (
                    <NotificationBadge count={operationsTasksPending} label="unfinished checklists" tone="operation" />
                  )}
                  {key === "reports" && <NotificationBadge count={totalPaymentsToVerify} label="payments to verify" tone="verify" />}
                </span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 space-y-6">
        {notice && <div role="status" className={`rw-pop rounded-xl border px-4 py-3 text-sm ${notice.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{notice.text}</div>}

        {/* Dashboard summary counts. */}
        {activeSection === "dashboard" && <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Total users", stats?.users],
            ["Vehicles and tour units", stats?.vehicles],
            ["Vehicle bookings", stats?.vehicle_bookings],
            ["Tour bookings", stats?.tour_bookings],
          ].map(([label, value]) => (
            <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-md"><strong className="block text-3xl font-bold text-slate-950">{value ?? "—"}</strong><span className="mt-1 block text-sm text-slate-500">{label}</span></article>
          ))}
        </section>}

        {activeSection === "dashboard" && <BookingTrendChart vehicleBookings={data?.vehicle_bookings} tourBookings={data?.tour_bookings} />}

        {activeSection === "operations" && <>
          <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Store Operations</h2>
              <p className="mt-1 text-sm text-slate-500">Prepare vehicle handovers and returns. Cash reports require Admin reconciliation.</p>
            </div>
            <label className="text-sm font-semibold text-slate-700">Schedule date
              <input className={`mt-1 block ${inputClass}`} type="date" value={operationsDate} onChange={(event) => setOperationsDate(event.target.value)} />
            </label>
          </section>

          <div role="group" aria-label="Store operation type" className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <button type="button" aria-pressed={operationsTab === "pickups"} onClick={() => setOperationsTab("pickups")} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${operationsTab === "pickups" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              Vehicle pickups <span className="ml-1 opacity-75">({pickupsForDate.length})</span>
              <NotificationBadge count={pickupTasksPending} label="handover checklists pending" tone="pending" />
            </button>
            <button type="button" aria-pressed={operationsTab === "returns"} onClick={() => setOperationsTab("returns")} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${operationsTab === "returns" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              Vehicle returns <span className="ml-1 opacity-75">({returnsForDate.length})</span>
              <NotificationBadge count={returnTasksPending} label="return checklists pending" tone="pending" />
            </button>
          </div>

          <Table hidden={operationsTab !== "pickups"} title={`Vehicle pickups · ${operationsDate}`} headers={["Customer", "Vehicle", "Booking", "Payment", "License ID", "Handover checklist"]}>
            {pickupsForDate.map((booking) => {
              const inspection = getInspection(booking, "pickup");
              const payment = getVehiclePayment(booking);
              const licenseAvailable = booking.has_license_image || booking.license_image_path;
              return (
                <tr key={booking.id}>
                  <Cell>{booking.customer_name}</Cell><Cell>{booking.vehicle_name}</Cell><Cell>#{booking.id}</Cell>
                  <Cell>{payment ? <div className="space-y-1"><span className="block">{payment.status} · PHP {Number(payment.amount_due || 0).toFixed(2)} due</span>{user.role === "staff" && ["Unpaid", "Rejected", "Verified"].includes(payment.status) && Number(payment.amount_due) > 0 && <button type="button" onClick={() => { setNotice(null); setCashPayment({ booking, payment }); }} className="font-semibold text-orange-700 underline">Record cash</button>}{payment.payment_method === "Cash" && payment.status === "Submitted" && <span className="block text-xs text-amber-700">Cash awaiting Admin reconciliation</span>}</div> : "No payment record"}</Cell>
                  <Cell>{licenseAvailable ? booking.pickup_date?.slice(0, 10) <= actualToday ? <button type="button" onClick={() => { setPreviewImage({ title: "Driver's license ID", subtitle: `${booking.customer_name} · Booking #${booking.id}`, src: `/api/admin/bookings/vehicle/${booking.id}/license`, alt: `Driver's license ID for ${booking.customer_name}` }); setNotice(null); }} className="font-semibold text-orange-700 underline">View ID</button> : "Available on pickup date" : "Not provided"}</Cell>
                  <Cell>{inspection ? <div><span className="block text-emerald-700">Complete · {inspection.odometer_km} km · {inspection.fuel_level}</span><button type="button" onClick={() => { setNotice(null); setInspectionForm({ booking, stage: "pickup", existing: inspection }); }} className="mt-1 font-semibold text-orange-700 underline">Edit checklist</button></div> : <button type="button" onClick={() => { setNotice(null); setInspectionForm({ booking, stage: "pickup", existing: null }); }} className="font-semibold text-orange-700 underline">Record handover</button>}</Cell>
                </tr>
              );
            })}
          </Table>

          <Table hidden={operationsTab !== "returns"} title={`Vehicle returns · ${operationsDate}`} headers={["Customer", "Vehicle", "Booking", "Payment", "Return checklist"]}>
            {returnsForDate.map((booking) => {
              const inspection = getInspection(booking, "return");
              const payment = getVehiclePayment(booking);
              return (
                <tr key={booking.id}>
                  <Cell>{booking.customer_name}</Cell><Cell>{booking.vehicle_name}</Cell><Cell>#{booking.id}</Cell>
                  <Cell>{payment ? <div className="space-y-1"><span className="block">{payment.status} · PHP {Number(payment.amount_due || 0).toFixed(2)} due</span>{user.role === "staff" && ["Unpaid", "Rejected", "Verified"].includes(payment.status) && Number(payment.amount_due) > 0 && <button type="button" onClick={() => { setNotice(null); setCashPayment({ booking, payment }); }} className="font-semibold text-orange-700 underline">Record cash</button>}{payment.payment_method === "Cash" && payment.status === "Submitted" && <span className="block text-xs text-amber-700">Cash awaiting Admin reconciliation</span>}</div> : "No payment record"}</Cell>
                  <Cell>{inspection ? <div><span className="block text-emerald-700">Complete · {inspection.odometer_km} km · {inspection.fuel_level}</span><button type="button" onClick={() => { setNotice(null); setInspectionForm({ booking, stage: "return", existing: inspection }); }} className="mt-1 font-semibold text-orange-700 underline">Edit checklist</button></div> : getInspection(booking, "pickup") ? <button type="button" onClick={() => { setNotice(null); setInspectionForm({ booking, stage: "return", existing: null }); }} className="font-semibold text-orange-700 underline">Record return</button> : <span className="text-slate-400">Complete handover first</span>}</Cell>
                </tr>
              );
            })}
          </Table>
        </>}

        {/* Super-admin vehicle entry form. */}
        {isSuperAdmin && activeSection === "vehicles" && <section className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold text-slate-950">Add a vehicle</h2>
            {isSuperAdmin ? (
              <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={addVehicle}>
                <label className="text-sm font-medium text-slate-700">Name<input className={`mt-1 ${inputClass}`} required value={vehicleForm.name} onChange={(event) => setVehicleForm({ ...vehicleForm, name: event.target.value })} /></label>
                <label className="text-sm font-medium text-slate-700">Type<input className={`mt-1 ${inputClass}`} placeholder="Car, Bike, Tour Van" required value={vehicleForm.type} onChange={(event) => setVehicleForm({ ...vehicleForm, type: event.target.value })} /></label>
                <label className="text-sm font-medium text-slate-700">Category<input className={`mt-1 ${inputClass}`} required value={vehicleForm.category} onChange={(event) => setVehicleForm({ ...vehicleForm, category: event.target.value })} /></label>
                <label className="text-sm font-medium text-slate-700">Rate per day<input className={`mt-1 ${inputClass}`} placeholder="Php 2,400.00" required value={vehicleForm.price_per_day} onChange={(event) => setVehicleForm({ ...vehicleForm, price_per_day: event.target.value })} /></label>
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">Availability<select className={`mt-1 ${inputClass}`} value={vehicleForm.status} onChange={(event) => setVehicleForm({ ...vehicleForm, status: event.target.value })}>{STATUS_OPTIONS.map((status) => <option key={status}>{status}</option>)}</select></label>
                <div className="sm:col-span-2">
                  <label htmlFor="vehicle-details" className="block text-sm font-medium text-slate-700">Vehicle details <span className="font-normal text-slate-400">(separate each detail with a comma)</span></label>
                  <div className="mt-1 flex min-h-11 flex-wrap items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 transition hover:border-slate-400 focus-within:border-orange-500 focus-within:ring-4 focus-within:ring-orange-100">
                    {vehicleDetails.map((detail, index) => <span key={`${detail}-${index}`} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">{detail}<button type="button" aria-label={`Remove ${detail}`} className="font-bold text-slate-400 hover:text-rose-600" onClick={() => setVehicleDetails((current) => current.filter((_, tagIndex) => tagIndex !== index))}>×</button></span>)}
                    <input id="vehicle-details" className="min-w-32 flex-1 border-0 bg-transparent p-1 text-sm text-slate-900 outline-none placeholder:text-slate-400" placeholder="2 seats | Gasoline, 150cc, etc." value={vehicleDetailsInput} onChange={(event) => updateVehicleDetailsInput(event.target.value)} onKeyDown={handleVehicleDetailsKeyDown} />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <span className="block text-sm font-medium text-slate-700">Vehicle photo <span className="font-normal text-slate-400">(JPG, PNG or WEBP, up to {MAX_PHOTO_MB} MB)</span></span>
                  <input key={photoInputKey} id="vehicle-photo" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} />
                  {photo && photoPreview ? (
                    <div className="rw-pop mt-1 flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <img className="h-20 w-28 rounded-lg object-cover shadow-sm" src={photoPreview} alt="Selected vehicle preview" />
                      <div className="min-w-0 flex-1 text-sm"><p className="truncate font-semibold text-slate-800">{photo.name}</p><p className="text-xs text-slate-500">{(photo.size / 1024 / 1024).toFixed(2)} MB</p><div className="mt-2 flex gap-2"><label htmlFor="vehicle-photo" className="cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-100">Change</label><button type="button" onClick={clearPhoto} className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100">Remove</button></div></div>
                    </div>
                  ) : <label htmlFor="vehicle-photo" className="mt-1 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-orange-400 hover:bg-orange-50"><span className="text-2xl">📷</span><span className="text-sm font-semibold text-slate-700">Click to choose a photo</span><span className="text-xs text-slate-500">If you skip this, a default photo is shown</span></label>}
                </div>
                <div className="sm:col-span-2"><button className="rw-btn rounded-full bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-600/30 hover:bg-orange-700">Review and add vehicle</button></div>
              </form>
            ) : <p className="mt-3 text-sm text-slate-500">Only the Super Admin can manage vehicles.</p>}
          </section>

        </section>}

        {/* Fleet list and super-admin vehicle availability/delete actions. */}
        {activeSection === "vehicles" && <Table title="Vehicles" headers={["Photo", "Name", "Type", "Category", "Rate", "Status", ...(isSuperAdmin ? ["Actions"] : [])]}>
          {data?.vehicles.map((vehicle) => (
            <tr key={vehicle.id} className="transition-colors hover:bg-orange-50/40">
              <Cell><img className="h-12 w-[4.5rem] rounded-lg object-cover shadow-sm" src={withMeta(vehicle).imageUrl} alt={vehicle.name} /></Cell>
              <Cell className="font-medium text-slate-900">{vehicle.name}</Cell><Cell>{vehicle.type}</Cell><Cell>{vehicle.category}</Cell><Cell>{vehicle.price_per_day}</Cell>
              <Cell><span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ${STATUS_PILL[vehicle.status] || "bg-slate-100 text-slate-700 ring-slate-200"}`}>{vehicle.status}</span></Cell>
              {isSuperAdmin && (
                <Cell>
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex overflow-hidden rounded-lg ring-1 ring-slate-200" role="group" aria-label={`Set status of ${vehicle.name}`}>
                      {STATUS_OPTIONS.map((status) => {
                        const active = vehicle.status === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            disabled={active}
                            aria-pressed={active}
                            onClick={() => setVehicleStatus(vehicle, status)}
                            className={`px-3 py-1.5 text-xs font-semibold transition ${active ? "cursor-default bg-slate-900 text-white" : `bg-white text-slate-600 ${STATUS_BUTTON[status]}`}`}
                          >
                            {status}
                          </button>
                        );
                      })}
                    </div>
                    <button type="button" onClick={() => { if (window.confirm("Delete this vehicle?")) run(() => api.delete(`/admin/vehicles/${vehicle.id}`)); }} className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100">Delete</button>
                  </div>
                </Cell>
              )}
            </tr>
          ))}
        </Table>}

        {/* Vehicle and Tour Van reservation lists, including status updates. */}
        {activeSection === "bookings" && <>
        <div role="group" aria-label="Booking type" className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <button type="button" aria-pressed={bookingTab === "vehicle"} onClick={() => setBookingTab("vehicle")} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${bookingTab === "vehicle" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
            Vehicle bookings <span className="ml-1 opacity-75">({vehicleBookings.length})</span>
            <NotificationBadge count={vehiclePendingCount + vehiclePastDueCount} label="pending or overdue vehicle bookings" tone={vehiclePastDueCount ? "overdue" : "pending"} />
          </button>
          <button type="button" aria-pressed={bookingTab === "tour"} onClick={() => setBookingTab("tour")} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${bookingTab === "tour" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
            Tour Van bookings <span className="ml-1 opacity-75">({tourBookings.length})</span>
            <NotificationBadge count={tourPendingCount + tourPastDueCount} label="pending or overdue Tour Van bookings" tone={tourPastDueCount ? "overdue" : "pending"} />
          </button>
        </div>

        {pendingTourBookings.length > 0 && <Table hidden={bookingTab !== "tour"} title="Tour Van bookings awaiting confirmation" headers={["Customer", "Tour date", "Route", "Deposit status", "Action"]}>
          {pendingTourBookings.map((booking) => {
            const payment = getTourPayment(booking);
            return (
              <tr key={booking.id} className="transition-colors hover:bg-orange-50/40">
                <Cell>{booking.full_name}</Cell>
                <Cell>{booking.tour_date?.slice(0, 10)}</Cell>
                <Cell>{booking.route_name}</Cell>
                <Cell>{tourPaymentLabel(payment)}</Cell>
                <Cell><button type="button" onClick={() => updateBookingStatus("tour", booking.id, "Confirmed")} className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-200">Confirm booking</button></Cell>
              </tr>
            );
          })}
        </Table>}

        <Table hidden={bookingTab !== "vehicle"} title="Vehicle bookings" headers={["Customer", "Email", "Phone", ...(isSuperAdmin ? ["License no.", "License ID"] : []), "Payment attachment", "Vehicle", "Rate", "Pick-up", "Pick-up time", "Pick-up location", "Return", "Days", "Add-ons", "Total", "Notes", "Status"]}>
          {data?.vehicle_bookings.map((booking) => (
            <tr key={booking.id} className="transition-colors hover:bg-orange-50/40"><Cell>{booking.customer_name}</Cell><Cell>{dash(booking.email)}</Cell><Cell>{dash(booking.phone)}</Cell>{isSuperAdmin && <><Cell>{dash(booking.license_number)}</Cell><Cell>{booking.license_image_path ? <button type="button" onClick={() => { setPreviewImage({ title: "Driver's license ID", subtitle: `${booking.customer_name} · Booking #${booking.id}`, src: `/api/admin/bookings/vehicle/${booking.id}/license`, alt: `Driver's license ID for ${booking.customer_name}` }); setNotice(null); }} className="font-semibold text-orange-700 underline underline-offset-2 hover:text-orange-900">View ID</button> : "—"}</Cell></>}<Cell>{isSuperAdmin && booking.payment_proof_path ? <a className="font-semibold text-orange-700 underline" href={`/api/admin/bookings/vehicle/${booking.id}/payment-proof`}>View proof</a> : booking.payment_proof_path ? "Admin only" : "—"}</Cell><Cell>{booking.vehicle_name}</Cell><Cell>{booking.vehicle_price}</Cell><Cell>{booking.pickup_date?.slice(0, 10)}</Cell><Cell>{dash(booking.pickup_time)}</Cell><Cell className="max-w-xs whitespace-normal">{dash(booking.pickup_location)}</Cell><Cell>{booking.return_date?.slice(0, 10)}</Cell><Cell>{booking.rental_days}</Cell><Cell>{booking.addon_total ?? "Php 0.00"}</Cell><Cell>{booking.total_price}</Cell><Cell className="max-w-xs whitespace-normal">{dash(booking.notes)}</Cell><Cell><BookingStatus value={booking.status} onChange={(status) => updateBookingStatus("vehicle", booking.id, status)} /></Cell></tr>
          ))}
        </Table>

        {/* Tour Van booking table. */}
        <Table hidden={bookingTab !== "tour"} title="Tour van bookings" headers={["Name", "Email", "Phone", "Tour date", "Guests", "Route", "Deposit status", "Pick-up time", "Pick-up location", "Emergency contact", "Add-ons", "Total", "Notes", "Status / confirmation"]}>
          {data?.tour_bookings.map((booking) => {
            const payment = getTourPayment(booking);
            return (
              <tr key={booking.id} className="transition-colors hover:bg-orange-50/40">
                <Cell>{booking.full_name}</Cell>
                <Cell>{dash(booking.email)}</Cell>
                <Cell>{booking.phone}</Cell>
                <Cell>{booking.tour_date?.slice(0, 10)}</Cell>
                <Cell>{booking.guests}</Cell>
                <Cell>{booking.route_name}</Cell>
                <Cell>
                  {payment
                    ? <span className="font-semibold">{tourPaymentLabel(payment)}</span>
                    : isSuperAdmin && booking.payment_proof_path
                      ? <a className="font-semibold text-orange-700 underline" href={`/api/admin/bookings/tour/${booking.id}/payment-proof`}>View proof</a>
                      : booking.payment_proof_path ? "Admin only" : "No payment record"}
                </Cell>
                <Cell>{dash(booking.pickup_time)}</Cell>
                <Cell className="max-w-xs whitespace-normal">{dash(booking.pickup_location)}</Cell>
                <Cell>{booking.emergency_contact ? `${booking.emergency_contact} (${dash(booking.emergency_phone)})` : "—"}</Cell>
                <Cell>{(booking.add_ons || []).map((addon) => `${addon.label} × ${addon.quantity}`).join(", ") || "—"}</Cell>
                <Cell>{booking.total_price || "—"}</Cell>
                <Cell className="max-w-xs whitespace-normal">{dash(booking.notes)}</Cell>
                <Cell>
                  <div className="flex flex-col items-start gap-2">
                    <BookingStatus value={booking.status} onChange={(status) => updateBookingStatus("tour", booking.id, status)} />
                    {booking.status === "Pending" && <button type="button" onClick={() => updateBookingStatus("tour", booking.id, "Confirmed")} className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-200">Confirm booking</button>}
                  </div>
                </Cell>
              </tr>
            );
          })}
        </Table>
        </>}

        {/* Customer/admin account directory and submitted reviews. */}
        {activeSection === "users" && <>
        <div role="group" aria-label="User account management category" className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <button type="button" aria-pressed={usersTab === "customers"} onClick={() => setUsersTab("customers")} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${usersTab === "customers" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
            User accounts <span className="ml-1 opacity-75">({data?.users?.length ?? 0})</span>
          </button>
          <button type="button" aria-pressed={usersTab === "admins"} onClick={() => setUsersTab("admins")} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${usersTab === "admins" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
            Admin & Staff <span className="ml-1 opacity-75">({data?.admins?.length ?? 0})</span>
          </button>
          <button type="button" aria-pressed={usersTab === "reviews"} onClick={() => setUsersTab("reviews")} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${usersTab === "reviews" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
            User reviews <span className="ml-1 opacity-75">({data?.reviews?.length ?? 0})</span>
          </button>
        </div>

        <Table hidden={usersTab !== "customers"} title="User accounts" headers={["ID", "Username", "Email", "Phone", "Joined", "Actions"]}>
          {data?.users.map((customer) => <tr key={customer.id}><Cell>{customer.id}</Cell><Cell>{customer.name}</Cell><Cell>{customer.email}</Cell><Cell>{dash(customer.phone)}</Cell><Cell>{customer.created_at}</Cell><Cell><button type="button" onClick={() => { if (window.confirm(`Delete the account for ${customer.email}? This cannot be undone.`)) run(() => api.delete(`/admin/users/${customer.id}`)); }} className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100">Delete account</button></Cell></tr>)}
        </Table>

        <Table hidden={usersTab !== "admins"} title="Admin and Staff accounts" headers={["ID", "Name", "Email", "Phone", "Role", "Joined", "Actions"]} action={isSuperAdmin && <button type="button" onClick={() => setShowAdminAccountModal(true)} className="rounded-full bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700">Create Admin or Staff</button>}>
          {data?.admins.map((admin) => <tr key={admin.id}><Cell>{admin.id}</Cell><Cell>{admin.name}</Cell><Cell>{admin.email}</Cell><Cell>{dash(admin.phone)}</Cell><Cell>{admin.role === "super_admin" ? "Admin" : admin.role}</Cell><Cell>{admin.created_at}</Cell><Cell><div className="flex items-center gap-2"><select aria-label={`Role for ${admin.name}`} className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={admin.role === "super_admin" ? "admin" : admin.role} disabled={admin.id === user.id} onChange={(event) => run(() => api.patch(`/admin/admins/${admin.id}/role`, { role: event.target.value }))}><option value="admin">Admin</option><option value="staff">Staff</option></select><button type="button" disabled={admin.id === user.id} onClick={() => { if (window.confirm(`Delete ${admin.name}'s account?`)) run(() => api.delete(`/admin/admins/${admin.id}`)); }} className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-40">Delete</button></div></Cell></tr>)}
        </Table>

        <Table hidden={usersTab !== "reviews"} title="User reviews" headers={["Username", "Email", "Rating", "Review", "Approval status", "Created at"]}>
          {data?.reviews.map((review) => <tr key={review.id}><Cell>{review.reviewer_name}</Cell><Cell>{dash(review.email)}</Cell><Cell>{review.rating}/5</Cell><Cell className="max-w-lg whitespace-normal">{review.review_text}</Cell><Cell><ReviewStatus value={review.status} onChange={(status) => updateReviewStatus(review, status)} /></Cell><Cell>{review.created_at}</Cell></tr>)}
        </Table>
        </>}

        {activeSection === "reports" && <>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div><h2 className="text-lg font-bold text-slate-950">Reports and transactions</h2><p className="mt-1 text-sm text-slate-500">Review booking totals and payment evidence. CSV exports the current transaction list.</p></div>
            <button type="button" onClick={exportTransactions} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">Export {transactionsTab === "vehicle" ? "Vehicle" : "Tour Van"} CSV</button>
          </section>
          <div role="group" aria-label="Transaction type" className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <button type="button" aria-pressed={transactionsTab === "vehicle"} onClick={() => setTransactionsTab("vehicle")} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${transactionsTab === "vehicle" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              Vehicle transactions <span className="ml-1 opacity-75">({(data?.payments || []).filter((payment) => payment.type === "vehicle").length})</span>
              <NotificationBadge count={vehiclePaymentsToVerify} label="vehicle payments to verify" tone="verify" />
            </button>
            <button type="button" aria-pressed={transactionsTab === "tour"} onClick={() => setTransactionsTab("tour")} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${transactionsTab === "tour" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              Tour Van transactions <span className="ml-1 opacity-75">({(data?.payments || []).filter((payment) => payment.type === "tour").length})</span>
              <NotificationBadge count={tourPaymentsToVerify} label="Tour Van payments to verify" tone="verify" />
            </button>
          </div>
          <Table title={`${transactionsTab === "vehicle" ? "Vehicle" : "Tour Van"} transactions`} headers={["Booking ref.", "Transaction ID", "Method", "Customer", "Email", "Booking", "Total", "Deposit", "Paid", "Due", "GCash ref.", "Receipt", "Status", ...(isSuperAdmin ? ["Review"] : []), "Created"]}>
            {(data?.payments || []).filter((payment) => payment.type === transactionsTab).map((payment) => <tr key={`${payment.type}-${payment.id}`}><Cell>{payment.reference}</Cell><Cell>{dash(payment.transaction_reference)}</Cell><Cell>{payment.payment_method}</Cell><Cell>{payment.customer}</Cell><Cell>{dash(payment.email)}</Cell><Cell>{payment.description}</Cell><Cell>{payment.total}</Cell><Cell>{payment.deposit}</Cell><Cell>{payment.amount_paid}</Cell><Cell>{payment.amount_due}</Cell><Cell>{dash(payment.gcash_reference)}</Cell><Cell>{isSuperAdmin && payment.proof ? <button type="button" onClick={() => { setPreviewImage({ title: "Payment receipt", subtitle: `${payment.reference} · ${payment.transaction_reference}`, src: `/api/admin/payments/${payment.id}/receipt`, alt: `Payment receipt for ${payment.reference}` }); setNotice(null); }} className="font-semibold text-orange-700 underline underline-offset-2 hover:text-orange-900">View receipt</button> : payment.proof ? "Admin only" : "—"}</Cell><Cell>{payment.status}</Cell>{isSuperAdmin && <Cell>{payment.status === "Submitted" ? <div className="flex gap-2"><button type="button" onClick={() => updatePaymentStatus(payment, "Verified")} className="rounded-lg bg-emerald-50 px-2 py-1.5 text-xs font-semibold text-emerald-800">Verify</button><button type="button" onClick={() => updatePaymentStatus(payment, "Rejected")} className="rounded-lg bg-rose-50 px-2 py-1.5 text-xs font-semibold text-rose-800">Reject</button></div> : payment.rejection_reason || "—"}</Cell>}<Cell>{payment.created_at}</Cell></tr>)}
          </Table>
        </>}

        {activeSection === "audit" && <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold text-slate-950">Audit Logs</h2>
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter audit log history">
              {[["history", "History"], ["booking", "Booking"], ["payment", "Payment"]].map(([key, label]) => <button key={key} type="button" aria-pressed={auditFilter === key} onClick={() => setAuditFilter(key)} className={`rounded-full px-4 py-2 text-sm font-semibold ${auditFilter === key ? "bg-orange-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{label}</button>)}
            </div>
          </section>
          <Table title="Audit log history" headers={["Date", "Actor", "Action", "Record", "Details"]}>
            {auditLogs.map((entry) => <tr key={entry.id}><Cell>{entry.created_at}</Cell><Cell>{entry.actor_type}{entry.actor_id ? ` #${entry.actor_id}` : ""}</Cell><Cell>{entry.action}</Cell><Cell>{entry.entity_type}{entry.entity_id ? ` #${entry.entity_id}` : ""}</Cell><Cell className="max-w-lg whitespace-normal">{formatAuditDetails(entry.details)}</Cell></tr>)}
          </Table>
        </>}
        </div>
      </div>

      {confirmingVehicle && (
        <div className="rw-fade-in fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/65 p-4">
          <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-vehicle-title" className="rw-pop my-auto w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <h2 id="confirm-vehicle-title" className="text-center text-2xl font-bold text-slate-950">Confirm vehicle details</h2>
            <p className="mt-1 text-center text-sm text-slate-500">Review this information before adding the vehicle to the fleet.</p>
            {photoPreview && <img className="mt-5 h-40 w-full rounded-2xl object-cover" src={photoPreview} alt={`Preview of ${vehicleForm.name || "vehicle"}`} />}
            <dl className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/70 text-sm">
              {[
                ["Name", vehicleForm.name],
                ["Type", vehicleForm.type],
                ["Category", vehicleForm.category],
                ["Rate per day", vehicleForm.price_per_day],
                ["Availability", vehicleForm.status],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-4 px-4 py-2.5">
                  <dt className="shrink-0 text-slate-500">{label}</dt>
                  <dd className="text-right font-semibold text-slate-900">{value || "—"}</dd>
                </div>
              ))}
              <div className="flex items-start justify-between gap-4 px-4 py-2.5">
                <dt className="shrink-0 text-slate-500">Details</dt>
                <dd className="flex flex-wrap justify-end gap-1.5">
                  {getVehicleDetailsValue()
                    ? getVehicleDetailsValue().split(",").map((detail) => detail.trim()).filter(Boolean).map((detail, index) => (
                        <span key={`${detail}-${index}`} className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-700 ring-1 ring-slate-200">{detail}</span>
                      ))
                    : <span className="font-semibold text-slate-900">Details on request</span>}
                </dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
              <button type="button" disabled={savingVehicle} onClick={() => setConfirmingVehicle(false)} className="rw-btn flex-1 rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Back to edit</button>
              <button type="button" disabled={savingVehicle} onClick={confirmAddVehicle} className="rw-btn flex-1 rounded-full bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-orange-600/30 hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60">
                {savingVehicle ? "Adding…" : "Confirm and add"}
              </button>
            </div>
          </section>
        </div>
      )}
      {previewImage && <ImagePreviewModal {...previewImage} onClose={() => setPreviewImage(null)} />}
      {inspectionForm && <StoreInspectionModal booking={inspectionForm.booking} stage={inspectionForm.stage} existing={inspectionForm.existing} busy={savingOperation} error={notice?.type === "error" ? notice.text : ""} onClose={() => setInspectionForm(null)} onSave={(values) => saveInspection(inspectionForm.booking, values)} />}
      {cashPayment && <CashReportModal booking={cashPayment.booking} payment={cashPayment.payment} busy={savingOperation} error={notice?.type === "error" ? notice.text : ""} onClose={() => setCashPayment(null)} onSave={(amount) => reportCashPayment(cashPayment.booking, cashPayment.payment, amount)} />}
      {showAdminAccountModal && isSuperAdmin && <AdminAccountModal onClose={() => setShowAdminAccountModal(false)} onCreated={(message) => { setShowAdminAccountModal(false); setNotice({ type: "success", text: message }); load(); }} />}
    </main>
  );
}
