// Validators
// Validators
// Validators

/* Validators */
export function cleanPhone(value) {
  return String(value ?? "").replace(/[\s\-()]/g, "");
}

/* Validators */
export function isValidPhone(value) {
  return /^(09|\+639)\d{9}$/.test(cleanPhone(value));
}

/* Validators */
export function isValidLicense(value) {
  return /^[A-Za-z0-9\- ]{5,20}$/.test(String(value ?? "").trim());
}

/* Validators */
export function formatLicenseNumber(value) {
  const characters = String(value ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 11);
  if (characters.length <= 3) return characters;
  if (characters.length <= 5) return `${characters.slice(0, 3)}-${characters.slice(3)}`;
  return `${characters.slice(0, 3)}-${characters.slice(3, 5)}-${characters.slice(5)}`;
}

/* Validators */
export function formatTime(value) {
  if (!value) return "";
  const [hourText, minute] = value.split(":");
  const hour = Number(hourText);
  if (Number.isNaN(hour)) return value;
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${minute} ${suffix}`;
}
