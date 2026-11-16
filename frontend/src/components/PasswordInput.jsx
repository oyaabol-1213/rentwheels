import { useState } from "react";

export default function PasswordInput({ label, className = "", ...inputProps }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...inputProps}
        aria-label={label}
        className={`${className} pr-16`}
        type={visible ? "text" : "password"}
      />
      <button
        type="button"
        aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
        className="absolute inset-y-0 right-3 my-auto grid h-8 w-8 place-items-center rounded text-orange-700 hover:text-orange-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
        >
          <path d="M2.25 12s3.5-6.75 9.75-6.75 9.75 6.75 9.75 6.75-3.5 6.75-9.75 6.75S2.25 12 2.25 12Z" />
          {visible ? (
            <path d="m3 3 18 18" />
          ) : (
            <circle cx="12" cy="12" r="2.75" />
          )}
        </svg>
      </button>
    </div>
  );
}
