import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import api, { errorMessage } from "../api.js";
import Footer from "../components/Footer.jsx";
import NavBar from "../components/NavBar.jsx";
import { SkeletonBlock } from "../components/Skeleton.jsx";
import { TOUR_ROUTES } from "../data/tourRoutes.js";
import { VEHICLE_META } from "../data/vehicleCatalog.js";
import { useAutoDismiss, useDocumentTitle } from "../hooks.js";

const money = (value) => `PHP ${Number(value || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const STATUS_STYLE = {
  Unpaid: "bg-amber-100 text-amber-800",
  Submitted: "bg-sky-100 text-sky-800",
  Verified: "bg-emerald-100 text-emerald-800",
  Rejected: "bg-rose-100 text-rose-800",
  Cancelled: "bg-slate-200 text-slate-700",
};

export default function GcashPayment() {
  useDocumentTitle("GCash Payment | RentWheels");
  const { paymentId } = useParams();
  const [searchParams] = useSearchParams();
  const accessToken = searchParams.get("access_token") || "";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useAutoDismiss(notice, setNotice, "");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    try {
      const { data: response } = await api.get(`/payments/${paymentId}`, {
        params: accessToken ? { access_token: accessToken } : {},
      });
      setData(response);
      setAmount(String(Number(response.payment.amount_due)));
      setError("");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to load payment information."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [paymentId, accessToken]);

  const previewUrl = useMemo(() => receipt ? URL.createObjectURL(receipt) : "", [receipt]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  function chooseReceipt(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!RECEIPT_TYPES.includes(file.type) || file.size > MAX_RECEIPT_BYTES) {
      setNotice("Receipt must be a JPG, JPEG, PNG, or WEBP image up to 5 MB.");
      event.target.value = "";
      return;
    }
    setNotice("");
    setReceipt(file);
  }

  async function submitReceipt(event) {
    event.preventDefault();
    setSubmitting(true);
    setNotice("");
    const body = new FormData();
    body.append("gcash_reference", reference.trim());
    body.append("amount_paid", amount);
    if (paymentDate) body.append("payment_date", paymentDate);
    body.append("receipt", receipt);
    if (accessToken) body.append("access_token", accessToken);

    try {
      const { data: response } = await api.post(`/payments/${paymentId}/receipt`, body);
      setNotice(response.message);
      setReceipt(null);
      setReference("");
      await load();
    } catch (requestError) {
      setNotice(errorMessage(requestError, "Could not submit this receipt."));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <>
        <NavBar />
        <main role="status" aria-label="Loading payment details" className="mx-auto min-h-screen max-w-4xl px-4 py-10 sm:px-6">
          <span className="sr-only">Loading payment details</span>
          <div aria-hidden="true" className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <SkeletonBlock className="h-52 rounded-none sm:h-64" />
            <div className="space-y-6 p-6 sm:p-8">
              <SkeletonBlock className="h-4 w-40" />
              <SkeletonBlock className="h-8 w-2/3" />
              <div className="grid gap-4 sm:grid-cols-2">
                <SkeletonBlock className="h-24 rounded-2xl" />
                <SkeletonBlock className="h-24 rounded-2xl" />
              </div>
              <SkeletonBlock className="h-12 w-full rounded-xl" />
              <SkeletonBlock className="h-12 w-44 rounded-full" />
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (error || !data) {
    return <><NavBar /><main className="mx-auto min-h-[60vh] max-w-4xl px-4 py-16"><div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800">{error || "Payment not found."}</div><Link className="mt-5 inline-block font-semibold text-orange-700" to="/">Return to RentWheels</Link></main><Footer /></>;
  }

  const { payment, booking, gcash, history } = data;
  const tourRoute = payment.booking_type === "tour" ? TOUR_ROUTES.find((route) => route.title === booking.item) : null;
  const fallbackImage = tourRoute
    ? `/needs/${tourRoute.image}`
    : `/needs/${VEHICLE_META[booking.item]?.image || "background.jpg"}`;
  const image = booking.image || fallbackImage;
  const cancelled = booking.status === "Cancelled" || payment.status === "Cancelled";
  const canSubmit = !cancelled && (payment.status === "Unpaid" || payment.status === "Rejected" || (payment.status === "Verified" && payment.remaining_balance > 0));
  const hasPreviousPayment = Number(payment.amount_paid) > 0 || payment.status === "Verified";
  const paymentChoices = hasPreviousPayment
    ? [{ value: Number(payment.remaining_balance), label: "Pay remaining balance" }]
    : [
      { value: Number(payment.deposit_amount), label: "Pay deposit" },
      ...(Number(payment.deposit_amount) === Number(payment.remaining_balance)
        ? []
        : [{ value: Number(payment.remaining_balance), label: "Pay in full" }]),
    ];
  const cashPendingReconciliation = payment.payment_method === "Cash" && payment.status === "Submitted";
  const displayedStatus = cancelled ? "Cancelled" : payment.status;

  return (
    <>
      <NavBar />
      <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:py-12">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-orange-600">RentWheels secure manual payment</p>
            <h1 className="mt-2 text-3xl font-extrabold text-slate-950">{cancelled ? "Cancelled booking" : "GCash payment"}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{cancelled ? "This booking is cancelled, so no additional payment can be submitted. Contact RentWheels about any payment already reported." : "Scan the supplied QR in the official GCash app, then submit your receipt here. Payment is not confirmed until an administrator verifies it."}</p>
          </div>

          {notice && <p role="status" className="mb-5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">{notice}</p>}

          <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_.9fr]">
            <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-950">{booking.item}</h2>
                  <p className="mt-1 text-sm text-slate-500">{booking.type} · Booking {payment.booking_reference}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[displayedStatus] || "bg-slate-100 text-slate-700"}`}>{displayedStatus}</span>
              </div>
              <div className="overflow-hidden rounded-2xl bg-slate-100">
                <img className="h-52 w-full object-cover" src={image} alt={booking.item} loading="lazy" decoding="async" onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = fallbackImage;
                }} />
              </div>

              <section>
                <h3 className="font-semibold text-slate-900">Transaction details</h3>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <Detail label="Customer" value={booking.customer_name} />
                  <Detail label="Transaction ID" value={payment.transaction_reference} />
                  <Detail label="Booking type" value={booking.type} />
                  <Detail label="Schedule" value={booking.schedule} />
                </dl>
              </section>

              <section>
                <h3 className="font-semibold text-slate-900">Booking information</h3>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <Detail label={payment.booking_type === "vehicle" ? "Rental duration" : "Guests"} value={booking.duration} />
                  <Detail label="Pick-up time" value={booking.pickup_time} />
                  <Detail label="Pick-up location" value={booking.pickup_location} />
                  <Detail label="Add-ons" value={(booking.add_ons || []).map((addon) => `${addon.label} × ${addon.quantity}`).join(", ") || "None"} />
                </dl>
              </section>

              <section className="rounded-2xl bg-orange-50 p-4">
                <h3 className="font-semibold text-slate-900">Payment summary</h3>
                <dl className="mt-3 space-y-2 text-sm">
                  <SummaryRow label="Booking total" value={money(payment.total_amount)} />
                  <SummaryRow label="Deposit amount" value={money(payment.deposit_amount)} />
                  <SummaryRow label="Amount to pay now" value={cancelled ? "No payment due" : money(canSubmit ? amount : payment.amount_due)} emphasized />
                  <SummaryRow label="Amount paid" value={money(payment.amount_paid)} />
                  <SummaryRow label="Remaining balance" value={money(payment.remaining_balance)} />
                  <SummaryRow label="Transaction fee" value={money(0)} />
                </dl>
              </section>

              {payment.rejection_reason && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><strong>Receipt rejected:</strong> {payment.rejection_reason}</p>}
              {payment.status === "Submitted" && !cashPendingReconciliation && <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">Receipt received. Your payment is waiting for administrator verification.</p>}
              {payment.status === "Verified" && payment.remaining_balance === 0 && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your payment has been fully verified.</p>}
              {history.length > 0 && (
                <section>
                  <h3 className="font-semibold text-slate-900">Transaction history</h3>
                  <ul className="mt-2 space-y-2 text-sm text-slate-600">
                    {history.map((event) => <li key={`${event.transaction_reference}-${event.action}-${event.created_at}`} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2"><span>{event.action} · {event.transaction_reference}</span><span>{event.reason || event.amount ? `${event.reason || money(event.amount)} · ` : ""}{new Date(event.created_at).toLocaleString()}</span></li>)}
                  </ul>
                </section>
              )}
            </section>

            <div className="space-y-5">
              {cashPendingReconciliation && <section role="status" className="rounded-3xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 shadow-sm"><h2 className="font-bold">Cash payment reported in store</h2><p className="mt-2">Your cash payment is waiting for Admin reconciliation. Please do not pay this amount again.</p></section>}

              {cancelled && <section role="status" className="rounded-3xl border border-slate-200 bg-slate-100 p-5 text-sm text-slate-700 shadow-sm"><h2 className="font-bold">Payment transaction closed</h2><p className="mt-2">The booking was cancelled. Payment instructions and receipt submission are disabled.</p></section>}

              {!cashPendingReconciliation && !cancelled && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-sm sm:p-7">
                <h2 className="text-lg font-bold text-slate-950">Scan to pay with GCash</h2>
                {gcash.qr_image ? <img className="mx-auto mt-4 aspect-square w-full max-w-xs rounded-xl border border-slate-200 bg-white object-contain p-2" src={gcash.qr_image} alt="RentWheels GCash payment QR code" /> : <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">The payment QR code has not been configured yet.</p>}
                <p className="mt-3 text-sm text-slate-600">Recipient: <strong className="text-slate-900">{gcash.recipient || "Contact RentWheels administrator"}</strong></p>
                <ol className="mt-5 space-y-2 text-left text-sm text-slate-600">
                  {["Open the official GCash app and choose Scan QR.", "Scan the RentWheels QR code.", "Confirm the recipient name and enter the exact amount shown.", "Complete payment in GCash, then return here to submit your receipt."].map((step, index) => <li key={step} className="flex gap-2"><span className="font-bold text-orange-600">{index + 1}.</span><span>{step}</span></li>)}
                </ol>
                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">RentWheels does not collect GCash passwords, MPINs, or OTPs. This is a manual transfer; the QR does not create an automatic payment session.</p>
              </section>
              )}

              {canSubmit && !cashPendingReconciliation && !cancelled && (
                <form onSubmit={submitReceipt} className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                  <h2 className="text-lg font-bold text-slate-950">Submit payment receipt</h2>
                  <label className="block text-sm font-medium text-slate-700">GCash reference number
                    <input className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm" required minLength={4} maxLength={100} value={reference} onChange={(event) => setReference(event.target.value)} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">Choose payment amount
                    {paymentChoices.length > 1
                      ? <select className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm" required value={amount} onChange={(event) => setAmount(event.target.value)}>
                        {paymentChoices.map((choice) => <option key={choice.label} value={choice.value}>{choice.label} · {money(choice.value)}</option>)}
                      </select>
                      : <span className="mt-1.5 block rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm">{paymentChoices[0]?.label} · {money(paymentChoices[0]?.value)}</span>}
                    <span className="mt-1 block text-xs text-slate-500">{paymentChoices.length > 1 ? "Pay the configured deposit or choose to settle the full booking total." : "The remaining balance is due for this payment."}</span>
                  </label>
                  <label className="block text-sm font-medium text-slate-700">Payment date <span className="font-normal text-slate-400">(optional)</span>
                    <input className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm" type="date" max={new Date().toISOString().slice(0, 10)} value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">Payment screenshot
                    <input className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-3 text-sm" type="file" accept="image/jpeg,image/png,image/webp" required={!receipt} onChange={chooseReceipt} />
                    <span className="mt-1 block text-xs text-slate-500">JPG, JPEG, PNG, or WEBP; up to 5 MB.</span>
                  </label>
                  {previewUrl && <div className="rounded-xl border border-slate-200 p-3"><img className="max-h-64 w-full rounded-lg object-contain" src={previewUrl} alt="Payment receipt preview" /><div className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{receipt.name}</span><button type="button" className="font-semibold text-rose-700" onClick={() => setReceipt(null)}>Remove</button></div></div>}
                  <button disabled={submitting || !receipt} className="rw-btn w-full rounded-full bg-orange-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{submitting ? "Submitting…" : "Submit payment"}</button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Detail({ label, value }) {
  return <div><dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-0.5 font-semibold text-slate-900">{value || "—"}</dd></div>;
}

function SummaryRow({ label, value, emphasized }) {
  return <div className={`flex justify-between gap-4 ${emphasized ? "border-y border-orange-200 py-2 font-bold text-orange-800" : "text-slate-600"}`}><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>;
}
