// OTP
// OTP
export const OTP_LENGTH = 6;

const onlyDigits = (text) => String(text ?? "").replace(/\D/g, "");

/**
 * Typing (or autofilling) into box `index`. `boxText` is what the box contains after the keystroke.
 * Returns the new code and the box that should get the cursor next (undefined = leave it where it is).
 */
export function typeIntoBox(value, index, boxText) {
  const typed = onlyDigits(boxText);

  // OTP
  if (!typed) {
    return { next: value.slice(0, index) + value.slice(index + 1), focusIndex: undefined };
  }

  // OTP
  const replacing = index < value.length;
  const incoming = replacing ? typed.slice(-1) : typed;
  const next = (value.slice(0, index) + incoming + value.slice(replacing ? index + 1 : index)).slice(0, OTP_LENGTH);

  return { next, focusIndex: Math.min(index + incoming.length, OTP_LENGTH - 1) };
}

/* OTP */
export function backspaceInEmptyBox(value, index) {
  return { next: value.slice(0, index - 1), focusIndex: index - 1 };
}

/* OTP */
export function pasteCode(text) {
  const next = onlyDigits(text).slice(0, OTP_LENGTH);
  if (!next) return null;
  return { next, focusIndex: next.length >= OTP_LENGTH ? OTP_LENGTH - 1 : next.length };
}
