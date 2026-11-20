import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errorMessage } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import { useAutoDismiss } from "../hooks.js";
import { SkeletonBlock } from "../components/Skeleton.jsx";

const statusClass = {
  Pending: "bg-amber-100 text-amber-800 ring-amber-200",
  Confirmed: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  Cancelled: "bg-rose-100 text-rose-800 ring-rose-200",
  Completed: "bg-sky-100 text-sky-800 ring-sky-200",
};

// My Bookings
function formatTime(value) {
  if (!value) return "";
  const [hour, minute] = value.split(":").map(Number);
  if (Number.isNaN(hour)) return value;
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

// My Bookings
function Detail({ label, value }) {
  if (!value) return null;
  return <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">{label}</span>{value}</div>;
}

function paymentPreventsCancellation(payment, legacyPaymentStatus) {
  return Boolean(payment && (
    Number(payment.amount_paid) > 0
    || ["Submitted", "Verified"].includes(payment.status)
  )) || ["Submitted", "Verified"].includes(legacyPaymentStatus);
}

function PaymentDetails({ payment, bookingStatus, bookingsFresh }) {
  if (!payment) return null;
  const bookingCancelled = ["cancelled", "canceled"].includes(String(bookingStatus).trim().toLowerCase());
  const transactionCancelled = ["cancelled", "canceled"].includes(String(payment.status).trim().toLowerCase());
  const paymentStatus = String(payment.status).trim().toLowerCase();
  const canPay = bookingsFresh
    && !bookingCancelled
    && !transactionCancelled
    && payment.remaining_balance > 0
    && ["unpaid", "rejected", "verified"].includes(paymentStatus);

  return (
    <div className="mt-4 rounded-2xl border border-orange-100 bg-orange-50/70 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">Payment · {payment.booking_reference}</p>
          <p className="mt-1 text-xs text-slate-600">Transaction {payment.transaction_reference} · {payment.status}</p>
        </div>
        {canPay && <Link to={`/payment/gcash/${payment.id}`} className="rounded-full bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700">{payment.status === "Verified" || Number(payment.amount_paid) > 0 ? "Pay remaining balance" : payment.status === "Rejected" ? "Resubmit payment" : "Pay deposit or full"}</Link>}
      </div>
      <p className="mt-2 text-xs text-slate-600">Paid PHP {payment.amount_paid.toFixed(2)} · Balance PHP {payment.remaining_balance.toFixed(2)}</p>
      {bookingCancelled && <p className="mt-2 text-xs text-rose-800">This booking is cancelled. No further payment can be submitted; contact RentWheels about any payment already reported.</p>}
      {!bookingCancelled && transactionCancelled && <p className="mt-2 text-xs text-rose-800">This unpaid payment transaction was closed when the booking was cancelled.</p>}
      {payment.status === "Submitted" && <p className="mt-2 text-xs text-sky-800">{payment.payment_method === "Cash" ? "Cash reported in store; waiting for Admin reconciliation. Do not collect this amount again." : "Receipt submitted and waiting for administrator verification."}</p>}
      {payment.rejection_reason && <p className="mt-2 text-xs text-rose-800">Receipt rejected: {payment.rejection_reason}</p>}
    </div>
  );
}

function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// My Bookings
export default function MyBookings() {
  const navigate = useNavigate();
  const { user, loading, logout } = useAuth();
  const [bookings, setBookings] = useState({ vehicle_bookings: [], tour_bookings: [] });
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [bookingsFresh, setBookingsFresh] = useState(false);
  const [updating, setUpdating] = useState(null);
  const [notice, setNotice] = useState(null);
  useAutoDismiss(notice, setNotice);
  const lastRefreshAt = useRef(0);
  const bookingRequestId = useRef(0);

  const loadBookings = useCallback(async () => {
    const requestId = ++bookingRequestId.current;
    try {
      const { data } = await api.get("/my-bookings");
      if (requestId !== bookingRequestId.current) return;
      setBookings(data);
      setBookingsFresh(true);
    } catch (err) {
      if (requestId !== bookingRequestId.current) return;
      setBookingsFresh(false);
      if (err.response?.status === 401) {
        navigate("/", { replace: true });
        return;
      }
      setNotice({ type: "error", text: errorMessage(err, "Unable to load your bookings.") });
    } finally {
      if (requestId === bookingRequestId.current) setLoadingBookings(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/", { replace: true });
      return;
    }

    if (user?.account_type === "admin") {
      setLoadingBookings(false);
      setNotice({ type: "error", text: "Admin accounts cannot make customer bookings." });
    } else if (user) {
      loadBookings();
    }
  }, [loading, user, navigate, loadBookings]);

  useEffect(() => {
    if (!user || user.account_type === "admin") return undefined;

    const refreshOnReturn = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastRefreshAt.current < 1000) return;
      lastRefreshAt.current = Date.now();
      void loadBookings();
    };

    window.addEventListener("focus", refreshOnReturn);
    window.addEventListener("pageshow", refreshOnReturn);
    return () => {
      window.removeEventListener("focus", refreshOnReturn);
      window.removeEventListener("pageshow", refreshOnReturn);
    };
  }, [user, loadBookings]);

  const cancelBooking = async (type, id) => {
    if (!window.confirm("Cancel this booking?")) return;
    setUpdating(id);
    setNotice(null);
    try {
      await api.patch(`/${type}-bookings/${id}/cancel`);
      const key = `${type}_bookings`;
      setBookings((current) => ({
        ...current,
        [key]: current[key].map((booking) => booking.id === id
          ? {
            ...booking,
            status: "Cancelled",
            payment_status: "Cancelled",
            payment: booking.payment ? { ...booking.payment, status: "Cancelled" } : null,
          }
          : booking),
      }));
      await loadBookings();
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err, "Unable to cancel this booking.") });
    } finally {
      setUpdating(null);
    }
  };

  async function handleLogout(e) {
    e.preventDefault();
    await logout();
    navigate("/");
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-slate-50 text-slate-800">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <Link className="flex items-center gap-3" to="/">
          <img src="/needs/carIcon-removebg-preview.png" alt="RentWheels logo" className="h-12 w-12" />
          <div>
            <div className="text-lg font-bold text-slate-900">RentWheels</div>
            <div className="text-xs uppercase tracking-[0.2em] text-slate-500">My Bookings</div>
          </div>
        </Link>

        <nav className="flex items-center gap-3 text-sm font-medium">
          <Link to="/profile" className="rounded-full border border-slate-300 px-3 py-2 text-slate-700 hover:border-slate-500">Profile</Link>
          <Link to="/" className="rounded-full border border-orange-300 bg-orange-50 px-3 py-2 text-orange-700 hover:bg-orange-100">Back Home</Link>
          <button type="button" onClick={handleLogout} className="rounded-full bg-slate-900 px-3 py-2 text-white hover:bg-slate-700">Log out</button>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pb-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-orange-600">Account</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">Your booking history</h1>
          <p className="mt-2 text-slate-600">Track your vehicle and tour bookings and cancel pending requests before they are approved.</p>
        </div>

        {notice && <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${notice.type === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{notice.text}</div>}

        {user?.account_type === "admin" ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">Bookings are for customers</h2>
            <p className="mt-2 text-slate-600">Admin and Staff accounts cannot make or manage customer bookings from this page.</p>
            <Link to="/admin" className="rw-btn mt-5 inline-flex rounded-full bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white">Go to Admin dashboard</Link>
          </section>
        ) : loadingBookings ? (
          <div role="status" aria-label="Loading bookings" className="space-y-6">
            <span className="sr-only">Loading bookings</span>
            {[0, 1].map((section) => (
              <section key={section} aria-hidden="true" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <SkeletonBlock className="h-6 w-40" />
                  <SkeletonBlock className="h-6 w-20 rounded-full" />
                </div>
                <div className="space-y-4">
                  {[0, 1].map((booking) => (
                    <div key={booking} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:flex-row md:items-center md:justify-between">
                      <div className="w-full space-y-3">
                        <SkeletonBlock className="h-3 w-28" />
                        <SkeletonBlock className="h-6 w-2/3" />
                        <SkeletonBlock className="h-4 w-1/2" />
                      </div>
                      <SkeletonBlock className="h-8 w-28 rounded-full" />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <>
            {/* My Bookings */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-semibold text-slate-900">Vehicle bookings</h2>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">{bookings.vehicle_bookings.length} total</span>
              </div>

              {bookings.vehicle_bookings.length === 0 ? (
                <p className="text-slate-500">No vehicle bookings yet.</p>
              ) : (
                <div className="space-y-4">
                  {bookings.vehicle_bookings.map((booking) => (
                    <article key={booking.id} className="rw-fade-up rounded-2xl border border-slate-200 bg-slate-50 p-4 transition duration-300 hover:border-orange-200 hover:bg-white hover:shadow-md">
                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Vehicle rental</div>
                          <h3 className="mt-1 text-xl font-semibold text-slate-900">{booking.vehicle_name}</h3>
                          <p className="mt-1 text-sm text-slate-600">Booked for {booking.customer_name}</p>
                        </div>

                        <span className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ${statusClass[booking.status] || "bg-slate-100 text-slate-700 ring-slate-200"}`}>
                          {booking.status}
                        </span>
                      </div>

                      <div className="mt-4 grid gap-3 text-sm text-slate-600 md:grid-cols-4">
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Pick-up</span>{formatDate(booking.pickup_date)}</div>
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Return</span>{formatDate(booking.return_date)}</div>
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Duration</span>{booking.rental_days} day(s)</div>
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Total</span>{booking.total_price}</div>
                      </div>
                      <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 text-sm text-slate-600 md:grid-cols-4">
                        <Detail label="Mobile" value={booking.phone} />
                        <Detail label="Driver's license" value={booking.license_number} />
                        <Detail label="Pick-up time" value={formatTime(booking.pickup_time)} />
                        <Detail label="Pick-up location" value={booking.pickup_location} />
                        <div className="md:col-span-4"><Detail label="Special requests" value={booking.notes} /></div>
                      </div>
                      {booking.add_ons?.length > 0 && <p className="mt-3 text-sm text-slate-600">Add-ons: {booking.add_ons.map((addon) => `${addon.label} × ${addon.quantity}`).join(", ")} <span className="font-semibold">({booking.addon_total})</span></p>}
                      <PaymentDetails payment={booking.payment} bookingStatus={booking.status} bookingsFresh={bookingsFresh} />

                      {booking.status === "Pending" && paymentPreventsCancellation(booking.payment, booking.payment_status) && <p className="mt-4 text-right text-xs text-amber-800">Cancellation is unavailable while a payment is being verified or after a deposit has been paid. Contact RentWheels for assistance.</p>}
                      {booking.status === "Pending" && !paymentPreventsCancellation(booking.payment, booking.payment_status) && (
                        <div className="mt-4 flex justify-end">
                          <button
                            type="button"
                            disabled={updating === booking.id}
                            onClick={() => cancelBooking("vehicle", booking.id)}
                            className="rw-btn rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {updating === booking.id ? "Cancelling…" : "Cancel booking"}
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* My Bookings */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-semibold text-slate-900">Tour bookings</h2>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">{bookings.tour_bookings.length} total</span>
              </div>

              {bookings.tour_bookings.length === 0 ? (
                <p className="text-slate-500">No tour bookings yet.</p>
              ) : (
                <div className="space-y-4">
                  {bookings.tour_bookings.map((booking) => (
                    <article key={booking.id} className="rw-fade-up rounded-2xl border border-slate-200 bg-slate-50 p-4 transition duration-300 hover:border-orange-200 hover:bg-white hover:shadow-md">
                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Tour van</div>
                          <h3 className="mt-1 text-xl font-semibold text-slate-900">{booking.vehicle_name}</h3>
                          <p className="mt-1 text-sm text-slate-600">Booked by {booking.customer_name}</p>
                        </div>

                        <span className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ${statusClass[booking.status] || "bg-slate-100 text-slate-700 ring-slate-200"}`}>
                          {booking.status}
                        </span>
                      </div>

                      <div className="mt-4 grid gap-3 text-sm text-slate-600 md:grid-cols-4">
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Tour date</span>{formatDate(booking.pickup_date)}</div>
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Guests</span>{booking.guests}</div>
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Phone</span>{booking.phone}</div>
                        <div><span className="block text-xs uppercase tracking-[0.2em] text-slate-400">Total</span>{booking.total_price}</div>
                      </div>
                      <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 text-sm text-slate-600 md:grid-cols-4">
                        <Detail label="Pick-up time" value={formatTime(booking.pickup_time)} />
                        <Detail label="Pick-up location" value={booking.pickup_location} />
                        <Detail label="Emergency contact" value={booking.emergency_contact ? `${booking.emergency_contact} (${booking.emergency_phone || "—"})` : ""} />
                        <div className="md:col-span-4"><Detail label="Special requests" value={booking.notes} /></div>
                      </div>
                      {booking.add_ons?.length > 0 && <p className="mt-3 text-sm text-slate-600">Add-ons: {booking.add_ons.map((addon) => `${addon.label} × ${addon.quantity}`).join(", ")} <span className="font-semibold">({booking.addon_total})</span></p>}
                      <PaymentDetails payment={booking.payment} bookingStatus={booking.status} bookingsFresh={bookingsFresh} />

                      {booking.status === "Pending" && paymentPreventsCancellation(booking.payment, booking.payment_status) && <p className="mt-4 text-right text-xs text-amber-800">Cancellation is unavailable while a payment is being verified or after a deposit has been paid. Contact RentWheels for assistance.</p>}
                      {booking.status === "Pending" && !paymentPreventsCancellation(booking.payment, booking.payment_status) && (
                        <div className="mt-4 flex justify-end">
                          <button
                            type="button"
                            disabled={updating === booking.id}
                            onClick={() => cancelBooking("tour", booking.id)}
                            className="rw-btn rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {updating === booking.id ? "Cancelling…" : "Cancel booking"}
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
