import { useState } from "react";

export default function PasswordInput({ label, className = "", ...inputProps }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...inputProps}
        aria-label={label}
        className={`${className} pr-12`}
        type={visible ? "text" : "password"}
        onPaste={(event) => event.preventDefault()}
        onCopy={(event) => event.preventDefault()}
        onCut={(event) => event.preventDefault()}
        onDrop={(event) => event.preventDefault()}
      />
      <button
        type="button"
        aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-2 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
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
          {visible ? (
            <>
              <path d="M2.2 12s3.5-7 9.8-7 9.8 7 9.8 7-3.5 7-9.8 7-9.8-7-9.8-7Z" />
              <circle cx="12" cy="12" r="2.6" />
            </>
          ) : (
            <>
              <path d="M3 3l18 18" />
              <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
              <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.3 0 9.8 7 9.8 7a15.3 15.3 0 0 1-3.2 4.1" />
              <path d="M6.2 6.2C3.6 8 2.2 12 2.2 12s3.5 7 9.8 7a10.7 10.7 0 0 0 2.1-.2" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
