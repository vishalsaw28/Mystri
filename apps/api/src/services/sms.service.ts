import { env } from "../config/env.js";
import { HttpError } from "../utils/http-error.js";
import { msg91Phone } from "../utils/phone.js";

export async function deliverLoginCode(phone: string, code: string): Promise<void> {
  if (env.OTP_DELIVERY_MODE === "console") {
    console.info("[Mystri development OTP] " + phone + ": " + code);
    return;
  }

  await sendSms(phone, env.MSG91_SMS_TEMPLATE_ID!, code);
}

export async function sendSms(phone: string, template: string, value: string) {
  let response: Response;
  try {
    response = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      headers: {
        accept: "application/json",
        authkey: env.MSG91_AUTH_KEY!,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        template_id: template,
        recipients: [
          {
            mobiles: msg91Phone(phone),
            VAR1: value
          }
        ]
      }),
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    throw new HttpError(502, "Could not send the message. Try again shortly");
  }

  if (!response.ok) {
    console.error("MSG91 rejected an SMS with HTTP status " + response.status);
    throw new HttpError(502, "Could not send the message. Try again shortly");
  }

  const responseText = await response.text();
  if (responseText) {
    try {
      const result = JSON.parse(responseText) as { type?: unknown } | null;
      if (result && typeof result.type === "string" && result.type.toLowerCase() === "error") {
        console.error("MSG91 returned an SMS delivery error");
        throw new HttpError(502, "Could not send the message. Try again shortly");
      }
    } catch (error) {
      if (error instanceof HttpError) {
        throw error;
      }
      // Some MSG91 success responses are plain text, so an unreadable body is not treated as a failure.
    }
  }
}
