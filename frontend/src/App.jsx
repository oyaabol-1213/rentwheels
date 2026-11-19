import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Home from "./pages/Home.jsx";
import Vehicles from "./pages/Vehicles.jsx";
import TourVan from "./pages/TourVan.jsx";
import About from "./pages/About.jsx";
import Profile from "./pages/Profile.jsx";
import Admin from "./pages/Admin.jsx";
import MyBookings from "./pages/MyBookings.jsx";
import Terms from "./pages/Terms.jsx";
import FAQ from "./pages/FAQ.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import BicolRouteBoard from "./pages/BicolRouteBoard.jsx";
import GcashPayment from "./pages/GcashPayment.jsx";

// Shared route table for the public site, customer account pages, and admin panel.
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  return (
    <>
      <ScrollToTop />
      {/* The wrapper is keyed by the path, so every page change replays a short fade (see .rw-page in app.css). */}
      <div key={pathname} className="rw-page">
      {/* Page routes map each URL to its website screen; unknown paths return home. */}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/vehicles" element={<Vehicles />} />
          <Route path="/tour-van" element={<TourVan />} />
          <Route path="/bicol-route-board" element={<BicolRouteBoard />} />
          <Route path="/payment/gcash/:paymentId" element={<GcashPayment />} />
          <Route path="/about" element={<About />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/my-bookings" element={<MyBookings />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/faq" element={<FAQ />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </>
  );
}
