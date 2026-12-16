import { callServerFunction } from "@/lib/db/serverFunctions";
import { readRazorpayMessage, signatureIsValid } from "@/lib/payments/razorpay";

// Razorpay's messages about payment links. Only a correctly signed message
// is acted on; the database makes sure a payment repeated by Razorpay still
// gives one receipt. Answers 200 once handled (or safely ignored) so that
// Razorpay stops retrying, and 500 when it should try again later.

const refusedForGood = new Set(["unknown_link", "amount_mismatch"]);

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();
  if (!signatureIsValid(rawBody, request.headers.get("x-razorpay-signature"))) {
    return new Response("Signature not valid", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return new Response("Not understood", { status: 400 });
  }
  const message = readRazorpayMessage(body);
  if (message.kind === "ignored") return new Response("Ignored", { status: 200 });

  const result =
    message.kind === "paid"
      ? await callServerFunction("record_payment_link_paid", {
          p_link_id: message.linkId,
          p_razorpay_id: message.razorpayId,
          p_payment_reference: message.paymentReference,
          p_amount_paise: message.amountPaise,
          p_paid_on: message.paidOn,
        })
      : await callServerFunction("record_payment_link_closed", {
          p_link_id: message.linkId,
          p_razorpay_id: message.razorpayId,
          p_status: message.status,
        });

  if (result.ok) return new Response("Recorded", { status: 200 });
  // A message that can never be recorded (not our link, wrong amount) is not
  // retried; the problem is in the log for staff to check with Razorpay.
  if (result.hint && refusedForGood.has(result.hint)) return new Response("Refused", { status: 200 });
  return new Response("Try again later", { status: 500 });
}
