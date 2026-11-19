import { useState } from "react";
import { Link } from "react-router-dom";
import Footer from "../components/Footer.jsx";
import NavBar from "../components/NavBar.jsx";
import { ROUTE_OPTIONS, STOP_NOTES, TOUR_ROUTES } from "../data/tourRoutes.js";
import { useDocumentTitle } from "../hooks.js";

const STATUS_CLASSES = {
  available: "bg-emerald-100 text-emerald-800",
  limited: "bg-amber-100 text-amber-800",
  unavailable: "bg-slate-100 text-slate-600",
};
const FILTERS = [
  ["all", "All routes"],
  ["available", "Available"],
  ["limited", "Limited"],
  ["unavailable", "Paused"],
];
const TRIP_PLANNING_NOTES = [
  "Hotel or airport pickup can be added to your booking.",
  "Add extra food, souvenir, and photo stops to your itinerary.",
  "Private groups can request a flexible pace.",
];

export default function BicolRouteBoard() {
  useDocumentTitle("Bicol Routes | RentWheels");
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(TOUR_ROUTES[0].id);
  const visibleRoutes = TOUR_ROUTES.filter((route) => filter === "all" || route.status === filter);
  const selectedRoute = visibleRoutes.find((route) => route.id === selectedId) || visibleRoutes[0];
  const bookableRoute = ROUTE_OPTIONS.includes(selectedRoute.title) ? selectedRoute.title : "Custom Bicol itinerary";
  const bookingUrl = `/tour-van?route=${encodeURIComponent(bookableRoute)}#booking`;

  function changeFilter(nextFilter) {
    setFilter(nextFilter);
    const firstRoute = TOUR_ROUTES.find((route) => nextFilter === "all" || route.status === nextFilter);
    if (firstRoute) setSelectedId(firstRoute.id);
  }

  return (
    <>
      <NavBar />
      <main className="min-h-screen bg-slate-50">
        <section className="bg-slate-950 px-4 py-14 text-white sm:py-18">
          <div className="mx-auto max-w-7xl sm:px-6 lg:px-8">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-orange-300">Explore Bicol with RentWheels</p>
            <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">Bicol Routes</h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">Compare local trips, suggested stops, travel times, rates, and planning notes. Choose a route to see its full itinerary.</p>
            <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter routes by availability">
              {FILTERS.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => changeFilter(key)} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-150 ${filter === key ? "bg-orange-600 text-white" : "bg-white/10 text-slate-200 hover:bg-white/20"}`}>{label}</button>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[.9fr_1.1fr] lg:px-8 lg:py-12">
          <nav aria-label="Bicol routes" className="space-y-3">
            {visibleRoutes.map((route) => (
              <button key={route.id} type="button" aria-pressed={selectedRoute.id === route.id} onClick={() => setSelectedId(route.id)} className={`rw-lift w-full rounded-2xl border p-4 text-left ${selectedRoute.id === route.id ? "border-orange-400 bg-orange-50 shadow-sm" : "border-slate-200 bg-white hover:border-orange-200"}`}>
                <div className="flex items-center justify-between gap-3">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLASSES[route.status]}`}>{route.statusText}</span>
                  <span className="text-xs text-slate-500">{route.duration}</span>
                </div>
                <h2 className="mt-3 text-lg font-bold text-slate-950">{route.title}</h2>
                <p className="mt-1 text-sm text-slate-600">{route.route}</p>
                <p className="mt-3 text-sm font-semibold text-orange-700">{route.price}</p>
              </button>
            ))}
          </nav>

          <article key={selectedRoute.id} className="rw-route-change overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="relative min-h-56 overflow-hidden p-6 text-white sm:min-h-64">
              <img className="absolute inset-0 h-full w-full object-cover" src={`/needs/${selectedRoute.image}`} alt={selectedRoute.title} loading="lazy" decoding="async" />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 to-slate-950/35" />
              <div className="relative">
                <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLASSES[selectedRoute.status]}`}>{selectedRoute.statusText}</span>
                <p className="mt-4 text-xs font-bold uppercase tracking-[0.22em] text-orange-200">{selectedRoute.label}</p>
                <h2 className="mt-2 text-2xl font-bold sm:text-3xl">{selectedRoute.title}</h2>
                <p className="mt-2 max-w-xl text-sm leading-6 text-white/85">{selectedRoute.copy}</p>
              </div>
            </div>

            <div className="p-5 sm:p-7">
              <p className="text-sm leading-6 text-slate-600">{selectedRoute.summary}</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {[
                  [selectedRoute.duration, "Estimated duration"],
                  [selectedRoute.price, "Starting rate"],
                  [selectedRoute.best, "Recommended for"],
                ].map(([value, label]) => (
                  <div key={label} className="rounded-xl bg-slate-50 p-3">
                    <strong className="block text-sm text-slate-900">{value}</strong>
                    <span className="mt-1 block text-xs text-slate-500">{label}</span>
                  </div>
                ))}
              </div>

              <h3 className="mt-6 font-semibold text-slate-900">Suggested stops</h3>
              <ol className="mt-3 space-y-3">
                {selectedRoute.stops.map((stop, index) => (
                  <li key={stop} className="flex gap-3 text-sm">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-orange-100 text-xs font-bold text-orange-700">{index + 1}</span>
                    <span><strong className="text-slate-800">{stop}</strong><span className="mt-0.5 block text-slate-500">{selectedRoute.id === "mayon" ? STOP_NOTES[index] : "A suggested stop on this itinerary."}</span></span>
                  </li>
                ))}
              </ol>

              <div className="mt-6 grid gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <div>
                  <h3 className="font-semibold text-slate-900">Helpful notes</h3>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">
                    {selectedRoute.tips.map((tip) => <li key={tip}>{tip}</li>)}
                    <li>Bring light rain gear for changing weather.</li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Trip planning</h3>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">{TRIP_PLANNING_NOTES.map((note) => <li key={note}>{note}</li>)}</ul>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link to={bookingUrl} className="rw-btn rounded-full bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700">{selectedRoute.status === "unavailable" ? "Request a custom tour" : "Plan this route"}</Link>
                <span className="text-xs text-slate-500">The final itinerary can be adjusted when you request a booking.</span>
              </div>
            </div>
          </article>
        </section>
      </main>
      <Footer />
    </>
  );
}
