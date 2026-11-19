export default function PaymentMethodSelector() {
  return (
    <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
      <legend className="px-2 text-sm font-semibold text-slate-800">Payment method</legend>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm">
        <input className="mt-1 accent-orange-600" type="radio" name="payment-method" value="GCash" checked readOnly />
        <span><strong className="block text-slate-900">GCash via QR</strong><span className="text-xs text-slate-600">Choose the configured deposit or pay the full booking total. Receipt verification is manual.</span></span>
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        {["Bank Transfer", "Other payment methods"].map((method) => <label key={method} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-400"><input type="radio" disabled /><span>{method} · Coming soon</span></label>)}
      </div>
    </fieldset>
  );
}
