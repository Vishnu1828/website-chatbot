// Transactional email via Resend.
// Two messages per lead:
//   1. Notification to the site owner, with reply_to = visitor (so a normal
//      Reply reaches the visitor directly — no inbound-email infra needed).
//   2. A confirmation to the visitor.
import { Resend } from "resend";

let _resend;
function resend() {
  if (!_resend) {
    if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not set");
    _resend = new Resend(process.env.RESEND_API_KEY);
  }
  return _resend;
}

function esc(s = "") {
  return String(s).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
}

/**
 * Send both emails for a captured lead.
 * @returns {Promise<{ownerId?: string, visitorId?: string}>}
 */
export async function sendLeadEmails({ name, email, message, intent }) {
  const from = process.env.FROM_EMAIL;
  const owner = process.env.OWNER_EMAIL;
  if (!from || !owner) throw new Error("FROM_EMAIL and OWNER_EMAIL must be set");

  const client = resend();
  const label = intent === "demo" ? "Demo request" : "Website enquiry";

  // 1) Notify the owner.
  const ownerRes = await client.emails.send({
    from,
    to: owner,
    replyTo: email, // reply goes straight to the visitor
    subject: `${label} from ${name}`,
    html: `
      <h2>${esc(label)}</h2>
      <p><strong>Name:</strong> ${esc(name)}</p>
      <p><strong>Email:</strong> ${esc(email)}</p>
      <p><strong>Message:</strong><br>${esc(message || "(none)")}</p>
      <hr>
      <p style="color:#888">Reply to this email to respond to ${esc(name)} directly.</p>
    `,
  });

  // 2) Confirm to the visitor.
  const visitorRes = await client.emails.send({
    from,
    to: email,
    replyTo: owner,
    subject: "Thanks — we'll be in touch shortly",
    html: `
      <p>Hi ${esc(name)},</p>
      <p>Thanks for reaching out! We've received your ${esc(
        intent === "demo" ? "demo request" : "message"
      )} and someone will get back to you very soon.</p>
      <p>If you have anything to add, just reply to this email.</p>
      <p>— The team</p>
    `,
  });

  return { ownerId: ownerRes.data?.id, visitorId: visitorRes.data?.id };
}
