import { HttpError } from "./http-error.js";

export function normalizeIndianPhone(input: string): string {
  const cleaned = input.trim().replace(/[\s()-]/g, "");
  const digits = cleaned.startsWith("+") ? cleaned.slice(1) : cleaned;
  const nationalNumber = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;

  if (!/^[6-9]\d{9}$/.test(nationalNumber)) {
    throw new HttpError(400, "Enter a valid 10-digit Indian mobile number");
  }

  return "+91" + nationalNumber;
}

export function maskPhone(phone: string): string {
  return phone.slice(0, 3) + "******" + phone.slice(-2);
}

export function msg91Phone(phone: string): string {
  return phone.replace(/^\+/, "");
}
