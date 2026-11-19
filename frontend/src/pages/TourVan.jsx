import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { errorMessage } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import AvailabilityCalendar from "../components/AvailabilityCalendar.jsx";
import NavBar from "../components/NavBar.jsx";
import Footer from "../components/Footer.jsx";
import { BookingSuccessModal, ConfirmBookingModal } from "../components/BookingModals.jsx";
import PaymentMethodSelector from "../components/PaymentMethodSelector.jsx";
import { ROUTE_OPTIONS, TOUR_ROUTES } from "../data/tourRoutes.js";
import { formatDisplayDate, formatPeso, priceNumber, todayISO } from "../utils/money.js";
import { cleanPhone, formatTime, isValidPhone } from "../utils/validators.js";
import { useAutoDismiss, useDocumentTitle } from "../hooks.js";

const EMPTY_FORM = {
  full_name: "",
  phone: "",
  tour_date: "",
  guests: "1-4 guests",
  route_name: ROUTE_OPTIONS[0],
  notes: "",
  pickup_location: "",
  pickup_time: "",
  emergency_contact: "",
  emergency_phone: "",
};
const ADDON_PICKUP_PRICE = 500;
const ADDON_STOP_PRICE = 500;
const PICKUP_SUGGESTIONS = ["Bicol International Airport, Daraga", "Legazpi City Grand Central Terminal"];
const CUSTOM_ROUTE_DISPLAY = {
  title: "Custom Bicol itinerary",
  label: "Flexible private tour",
  duration: "Flexible duration",
  price: "Custom quote",
  best: "Tailored to your group",
  copy: "Choose the places and pace that work best for your trip.",
  route: "A private itinerary planned around your preferred stops.",
  statusText: "Custom request",
  image: "featured-Picsart-AiImageEnhancer.jpg",
};

// Hero background that cross-fades between routes: the new photo is loaded first, then fades in
// on top of the old one, so the section never flashes empty while a photo downloads.
function RouteBackground({ src }) {
  const [shown, setShown] = useState(src); // photo on top
  const [behind, setBehind] = useState(null); // previous photo, kept underneath during the fade

  useEffect(() => {
    if (src === shown) return undefined;
    let cancelled = false;
    const preload = new Image();
    const swap = () => {
      if (cancelled) return;
      setBehind(shown);
      setShown(src);
    };
    preload.onload = swap;
    preload.onerror = swap;
    preload.src = src;
    return () => { cancelled = true; };
  }, [src, shown]);

  const photo = "pointer-events-none absolute inset-0 h-full w-full object-cover";
  return (
    <>
      {behind && <img key={behind} className={photo} src={behind} alt="" aria-hidden="true" decoding="async" />}
      <img key={shown} className={`${photo} ${behind ? "rw-crossfade" : ""}`} src={shown} alt="" aria-hidden="true" fetchpriority="high" decoding="async" />
    </>
  );
}

function futureISO() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// Tour Van route browser, pricing/add-ons, and customer reservation form.
export default function TourVan() {
  useDocumentTitle("Bicol Tourist Van | RentWheels");
  const { user, loading: authLoading, isLoggedIn, isAdmin, openLogin } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedRoute = searchParams.get("route");
  const [form, setForm] = useState(EMPTY_FORM);
  const [vanPrice, setVanPrice] = useState("PHP 5,800");
  const [saving, setSaving] = useState(false);
  const [bookedDates, setBookedDates] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [notice, setNotice] = useState(null);
  useAutoDismiss(notice, setNotice);
  const [pickupIncluded, setPickupIncluded] = useState(false);
  const [extraStops, setExtraStops] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  useAutoDismiss(confirmError, setConfirmError, "");
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    if (ROUTE_OPTIONS.includes(requestedRoute)) {
      setForm((current) => ({ ...current, route_name: requestedRoute }));
    }
  }, [requestedRoute]);

  useEffect(() => {
    if (window.location.hash !== "#booking") return undefined;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("booking")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [requestedRoute]);

  useEffect(() => {
    api.get("/vehicles")
      .then(({ data }) => {
        const van = data.vehicles.find((vehicle) => vehicle.type === "Tour Van");
        if (van?.price_per_day) setVanPrice(van.price_per_day);
      })
      .catch((err) => setNotice({ type: "error", text: errorMessage(err, "Could not load the tour van rate.") }));

    api.get("/tour-bookings/availability", { params: { from: todayISO(), to: futureISO() } })
      .then(({ data }) => setBookedDates(data.booked_dates))
      .catch((err) => setAvailabilityError(errorMessage(err, "Could not load tour availability.")))
      .finally(() => setAvailabilityLoading(false));
  }, []);

  useEffect(() => {
    if (user && !isAdmin) {
      setForm((current) => ({
        ...current,
        full_name: current.full_name || user.name || "",
        phone: current.phone || user.phone || "",
      }));
    }
  }, [user, isAdmin]);

  const selectedBookingRoute = TOUR_ROUTES.find((route) => route.title === form.route_name);
  const selectedRoute = selectedBookingRoute || (form.route_name === ROUTE_OPTIONS[ROUTE_OPTIONS.length - 1] ? CUSTOM_ROUTE_DISPLAY : TOUR_ROUTES[0]);
  const routePrice = selectedBookingRoute ? priceNumber(selectedBookingRoute.price) : 0;
  const basePrice = routePrice || priceNumber(vanPrice);
  const addonTotal = (pickupIncluded ? ADDON_PICKUP_PRICE : 0) + extraStops * ADDON_STOP_PRICE;
  const total = basePrice + addonTotal;
  const inputClass = "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100";
  const bookingLocked = authLoading || !isLoggedIn;

  const bookedDatesSet = useMemo(() => new Set(bookedDates.map((date) => date.slice(0, 10))), [bookedDates]);

  function setField(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  // Step 1: check the form, then open the "Are you sure?" popup.
  function submit(event) {
    event.preventDefault();
    setNotice(null);
    if (!isLoggedIn) {
      setNotice({ type: "error", text: "Log in or create a customer account before booking a tour van." });
      openLogin();
      return;
    }
    if (isAdmin) {
      setNotice({ type: "error", text: "Admin and Staff accounts cannot make customer bookings." });
      return;
    }
    if (availabilityError) {
      setNotice({ type: "error", text: availabilityError });
      return;
    }
    if (bookedDatesSet.has(form.tour_date)) {
      setNotice({ type: "error", text: "The tour van is already booked for this date." });
      return;
    }
    if (!isValidPhone(form.phone)) {
      setNotice({ type: "error", text: "Please enter a valid mobile number, like 09123456789." });
      return;
    }
    if (form.emergency_contact.trim() && !isValidPhone(form.emergency_phone)) {
      setNotice({ type: "error", text: "Please enter a valid emergency contact number, like 09123456789." });
      return;
    }
    setConfirmError("");
    setConfirming(true);
  }

  // The details shown in both popups ("Are you sure?" and "Request sent").
  const addonLines = [];
  if (pickupIncluded) addonLines.push("Hotel or airport pickup");
  if (extraStops > 0) addonLines.push(`${extraStops} extra stop${extraStops > 1 ? "s" : ""}`);
  const summaryRows = [
    ["Route", form.route_name],
    ["Tour date", formatDisplayDate(form.tour_date)],
    ["Guests", form.guests],
    ["Name", form.full_name.trim()],
    ["Mobile number", cleanPhone(form.phone)],
    ["Pick-up", form.pickup_time ? `${formatTime(form.pickup_time)} at ${form.pickup_location.trim()}` : ""],
    ["Emergency contact", form.emergency_contact.trim() ? `${form.emergency_contact.trim()} (${cleanPhone(form.emergency_phone)})` : ""],
    ["Special requests", form.notes.trim()],
    ["Add-ons", addonLines.join(", ")],
  ];

  // Step 2: the customer pressed "Yes, send request".
  async function sendBooking() {
    setSaving(true);
    setConfirmError("");
    try {
      const body = new FormData();
      Object.entries({
        full_name: form.full_name.trim(),
        phone: cleanPhone(form.phone),
        tour_date: form.tour_date,
        guests: form.guests,
        route_name: form.route_name,
        notes: form.notes.trim(),
        pickup_location: form.pickup_location.trim(),
        pickup_time: form.pickup_time,
        emergency_contact: form.emergency_contact.trim(),
        emergency_phone: cleanPhone(form.emergency_phone),
        payment_method: "GCash",
        agreed_to_policies: "1",
        add_ons: { pickup: pickupIncluded, extra_stops: Number(extraStops) },
      }).forEach(([key, value]) => {
        if (key === "add_ons") {
          body.append("add_ons[pickup]", value.pickup ? "1" : "0");
          body.append("add_ons[extra_stops]", String(value.extra_stops));
        } else {
          body.append(key, value);
        }
      });
      const { data } = await api.post("/tour-bookings", body);
      setSuccess({ reference: data.booking.id, rows: summaryRows, total: data.booking.total_price, payment: data.payment });
      setConfirming(false);
      setForm({ ...EMPTY_FORM, full_name: user?.name || "", phone: user?.phone || "" });
      setPickupIncluded(false);
      setExtraStops(0);
      const availability = await api.get("/tour-bookings/availability", { params: { from: todayISO(), to: futureISO() } });
      setBookedDates(availability.data.booked_dates);
    } catch (err) {
      if (err?.response?.status === 401) {
        setConfirming(false);
        setNotice({ type: "error", text: "Your session has expired. Log in to continue with this booking." });
        openLogin();
        return;
      }
      setConfirmError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <NavBar />
      <main className="bg-slate-50">
        <section className="relative isolate">
          <RouteBackground src={`/needs/${selectedRoute.image}`} />
          <div className="absolute inset-0 bg-gradient-to-br from-slate-950/75 via-slate-900/70 to-orange-950/65" />
          <div className="relative mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:py-16">
            <div className="flex flex-col justify-center lg:sticky lg:top-24 lg:self-start">
              <span className="w-fit rounded-full border border-white/30 bg-slate-950/30 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-orange-200">Explore Bicol with RentWheels</span>
              <h1 className="mt-5 max-w-3xl text-4xl font-extrabold leading-tight text-white sm:text-5xl">Private van rental for memorable Bicol trips.</h1>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-white/85">Plan a flexible day trip with a local driver, clear pricing, and a live calendar that helps you find an open tour date.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link className="rw-btn rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-md hover:bg-orange-700" to="/bicol-route-board">Explore Bicol Routes</Link>
                <a className="rw-btn rounded-full border border-white/50 bg-slate-950/20 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-950/40" href="#booking">Check availability</a>
              </div>
              <div key={selectedRoute.id} className="rw-route-change mt-9 rounded-2xl border border-white/20 bg-slate-950/55 p-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-200">Selected route</p>
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{selectedRoute.statusText}</span>
                </div>
                <h2 className="mt-2 text-2xl font-bold">{selectedRoute.title}</h2>
                <p className="mt-1 text-sm text-white/80">{selectedRoute.route}</p>
                <p className="mt-3 text-sm leading-6 text-white/85">{selectedRoute.copy}</p>
                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/90">
                  <span>{selectedRoute.duration}</span><span>{selectedRoute.price}</span><span>{selectedRoute.best}</span>
                </div>
              </div>
            </div>

          <section id="booking" className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-5 shadow-xl sm:p-7">
            {bookingLocked && (
              <div
                role={authLoading ? "status" : "alert"}
                className={`mb-5 flex flex-col gap-3 rounded-2xl border px-4 py-4 sm:flex-row sm:items-center sm:justify-between ${
                  authLoading ? "border-slate-200 bg-slate-50" : "border-orange-200 bg-orange-50"
                }`}
              >
                <div>
                  <p className={`font-bold ${authLoading ? "text-slate-800" : "text-orange-900"}`}>
                    {authLoading ? "Checking your account…" : "Log in first to book a Tour Van"}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {authLoading ? "Please wait a moment." : "Sign in or create a customer account to send a booking request."}
                  </p>
                </div>
                {!authLoading && (
                  <button
                    type="button"
                    onClick={openLogin}
                    className="rw-btn shrink-0 rounded-full bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700"
                  >
                    Log in or sign up
                  </button>
                )}
              </div>
            )}

            <div
              aria-hidden={bookingLocked}
              inert={bookingLocked ? "" : undefined}
              className={bookingLocked ? "pointer-events-none select-none blur-[3px] opacity-50 transition-all duration-200" : "transition-all duration-200"}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.22em] text-orange-600">Tour van reservation</p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-950">Plan your tour</h2>
                  <p className="mt-1 text-sm text-slate-500">Starting at {vanPrice} per day</p>
                </div>
                <img src="/needs/Hyundai Palisade-Picsart-AiImageEnhancer.jpg" alt="RentWheels tour vehicle" className="h-16 w-20 rounded-xl object-cover sm:h-20 sm:w-28" loading="lazy" decoding="async" />
              </div>

              <form onSubmit={submit} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">Full name
                  <input className={`mt-1.5 ${inputClass}`} type="text" placeholder="Your name" required value={form.full_name} onChange={setField("full_name")} />
                </label>
                <label className="text-sm font-medium text-slate-700">Phone number
                  <input className={`mt-1.5 ${inputClass}`} type="tel" placeholder="09xx xxx xxxx" required value={form.phone} onChange={setField("phone")} />
                </label>
              </div>

              <label className="block text-sm font-medium text-slate-700">Preferred route
                <select className={`mt-1.5 ${inputClass}`} value={form.route_name} onChange={setField("route_name")}>
                  {ROUTE_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <img key={selectedRoute.id} className="rw-image-enter h-14 w-20 rounded-lg object-cover" src={`/needs/${selectedRoute.image}`} alt="" loading="lazy" decoding="async" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">{selectedRoute.statusText} · {selectedRoute.duration}</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-900">{selectedRoute.title}</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">Guests
                  <select className={`mt-1.5 ${inputClass}`} value={form.guests} onChange={setField("guests")}>
                    <option>1-4 guests</option>
                    <option>5-8 guests</option>
                    <option>9-12 guests</option>
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">Tour date
                  <span className="mt-1.5 block rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-800">{form.tour_date || "Select a date below"}</span>
                </label>
              </div>
              {availabilityLoading ? (
                <div className="rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">Loading tour calendar…</div>
              ) : availabilityError ? (
                <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{availabilityError}</p>
              ) : (
                <AvailabilityCalendar selectedDate={form.tour_date} onSelect={(date) => setForm((current) => ({ ...current, tour_date: date }))} bookedDates={bookedDates} maxDate={futureISO()} />
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">Pick-up time
                  <input className={`mt-1.5 ${inputClass}`} type="time" required value={form.pickup_time} onChange={setField("pickup_time")} />
                </label>
                <label className="text-sm font-medium text-slate-700">Pick-up location
                  <input className={`mt-1.5 ${inputClass}`} type="text" required list="tour-pickup-places" placeholder="Hotel, airport, address…" maxLength={200} value={form.pickup_location} onChange={setField("pickup_location")} />
                  <datalist id="tour-pickup-places">{PICKUP_SUGGESTIONS.map((place) => <option key={place} value={place} />)}</datalist>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">Emergency contact <span className="font-normal text-slate-400">(optional)</span>
                  <input className={`mt-1.5 ${inputClass}`} type="text" placeholder="Name of a family member" maxLength={150} value={form.emergency_contact} onChange={setField("emergency_contact")} />
                </label>
                <label className="text-sm font-medium text-slate-700">Emergency contact number
                  <input className={`mt-1.5 ${inputClass}`} type="tel" inputMode="tel" placeholder="09123456789" maxLength={20} required={!!form.emergency_contact.trim()} value={form.emergency_phone} onChange={setField("emergency_phone")} />
                </label>
              </div>

              <label className="block text-sm font-medium text-slate-700">Special requests
                <textarea className={`mt-1.5 min-h-20 ${inputClass}`} placeholder="Accessibility needs, food allergies, preferred stops, etc." value={form.notes} onChange={setField("notes")} />
              </label>
              <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <legend className="px-2 text-sm font-semibold text-slate-800">Optional add-ons</legend>
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input className="mt-1 h-4 w-4 accent-orange-600" type="checkbox" checked={pickupIncluded} onChange={(event) => setPickupIncluded(event.target.checked)} />
                  <span className="flex flex-1 items-start justify-between gap-3"><span><strong className="block text-slate-800">Hotel or airport pickup</strong><span className="text-xs text-slate-500">Convenient pickup at your lodging or the airport</span></span><span className="whitespace-nowrap font-semibold text-slate-700">+{formatPeso(ADDON_PICKUP_PRICE)}</span></span>
                </label>
                <label className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <span><strong className="block text-slate-800">Extra tour stops</strong><span className="text-xs text-slate-500">Add custom stops to your itinerary</span></span>
                  <span className="flex items-center gap-2"><input className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-center" type="number" min="0" max="20" value={extraStops} onChange={(event) => setExtraStops(Math.max(0, Math.min(20, Number(event.target.value) || 0)))} /><span className="text-xs text-slate-600">× {formatPeso(ADDON_STOP_PRICE)} / stop</span></span>
                </label>
              </fieldset>

              <PaymentMethodSelector />

              {notice && <div role="alert" className={`rw-pop rounded-xl border px-4 py-3 text-sm ${notice.type === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{notice.text}</div>}

              <div className="flex items-center justify-between rounded-2xl bg-orange-50 px-4 py-3">
                <span className="text-sm font-semibold text-slate-700">Estimated total for {form.route_name}</span>
                <strong className="text-lg text-slate-950">{formatPeso(total)}</strong>
              </div>
              <button
                className="rw-btn w-full rounded-full bg-orange-600 px-5 py-3.5 font-semibold text-white shadow-md shadow-orange-600/30 hover:bg-orange-700 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                type={isLoggedIn ? "submit" : "button"}
                onClick={!isLoggedIn ? () => {
                  setNotice({ type: "error", text: "Log in or create a customer account before booking a tour van." });
                  openLogin();
                } : undefined}
                disabled={saving || (isLoggedIn && (availabilityLoading || !!availabilityError || !form.tour_date || bookedDatesSet.has(form.tour_date)))}
              >
                {isLoggedIn ? "Review & send booking request" : "Log in to book a tour van"}
              </button>
              <p className="text-center text-xs text-slate-500">{isLoggedIn ? "A booking request is pending until the team confirms it." : "A customer account is required to send a booking request."}</p>
              </form>
            </div>
          </section>
          </div>
        </section>
      </main>

      {confirming && (
        <ConfirmBookingModal
          title="Confirm your tour request"
          rows={summaryRows}
          total={formatPeso(total)}
          busy={saving}
          error={confirmError}
          onConfirm={sendBooking}
          onCancel={() => setConfirming(false)}
        />
      )}

      {success && (
        <BookingSuccessModal
          title="Tour request sent!"
          reference={success.reference}
          rows={success.rows}
          total={success.total}
          payment={success.payment}
          onClose={() => setSuccess(null)}
          onViewBookings={() => navigate("/my-bookings")}
        />
      )}
      <Footer />
    </>
  );
}
