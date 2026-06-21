const ALLOWED_ORIGINS = [
  "https://aidesignfeeds.com",
  "https://www.aidesignfeeds.com",
  "http://localhost:4321",
  "http://localhost:3000",
];

function corsHeaders(origin) {
  return {
    "access-control-allow-origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "content-type": "application/json",
  };
}

function json(body, status = 200, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders(origin),
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    // GET /?unsubscribe=email@example.com
    if (request.method === "GET") {
      const url = new URL(request.url);
      const unsubEmail = url.searchParams.get("unsubscribe");
      if (unsubEmail && env.RESEND_API_KEY && env.RESEND_AUDIENCE_ID) {
        try {
          await fetch(
            `https://api.resend.com/audiences/${env.RESEND_AUDIENCE_ID}/contacts/${encodeURIComponent(unsubEmail)}`,
            {
              method: "DELETE",
              headers: { "Authorization": `Bearer ${env.RESEND_API_KEY}` },
            }
          );
        } catch (err) {
          console.error("Unsubscribe error:", err);
        }
      }
      return new Response(
        `<html><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>You've been unsubscribed.</h2><p>Sorry to see you go.</p></body></html>`,
        { status: 200, headers: { "content-type": "text/html;charset=utf-8" } }
      );
    }

    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405, origin);
    }

    const contentType = request.headers.get("content-type") || "";
    let email;
    if (contentType.includes("application/json")) {
      const body = await request.json();
      email = body.email?.trim().toLowerCase();
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = await request.formData();
      email = form.get("email")?.toString().trim().toLowerCase();
    } else {
      return json({ error: "Unsupported content type" }, 400, origin);
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Invalid email address" }, 400, origin);
    }

    if (!env.RESEND_API_KEY) {
      console.error("Missing RESEND_API_KEY");
      return json({ error: "Server configuration error" }, 500, origin);
    }

    const domain = env.DOMAIN || "aidesignfeeds.com";
    const workerDomain = env.WORKER_DOMAIN || `subscribe.${domain}`;
    const fromAddress = `newsletter@${domain}`;

    try {
      // 1. Add contact to Resend audience (or use a default one)
      if (env.RESEND_AUDIENCE_ID) {
        const contactRes = await fetch(
          `https://api.resend.com/audiences/${env.RESEND_AUDIENCE_ID}/contacts`,
          {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${env.RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ email }),
          }
        );
        if (!contactRes.ok) {
          const err = await contactRes.text();
          console.error("Resend contacts API error:", contactRes.status, err);
        }
      }

      // 2. Send confirmation email
      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `AI Design Feeds <${fromAddress}>`,
          to: email,
          subject: "Welcome to AI Design Feeds!",
          html: `<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px">
  <h1 style="font-size:22px;margin:0 0 8px">You're subscribed! 🎉</h1>
  <p style="color:#555;line-height:1.6;margin:0 0 24px">
    Thanks for joining AI Design Feeds. Every week we curate the best articles at the intersection of AI and design — delivered straight to your inbox.
  </p>
  <p style="color:#555;line-height:1.6;margin:0 0 24px">
    In the meantime, check out the latest stories at <a href="https://${domain}" style="color:#0066cc">${domain}</a>.
  </p>
  <hr style="border:none;border-top:1px solid #eee;margin:24px 0" />
  <p style="color:#aaa;font-size:12px;margin:0">
    AI Design Feeds &middot; Curating the best of AI + Design<br/>
    <a href="https://${workerDomain}/?unsubscribe=${encodeURIComponent(email)}" style="color:#999;font-size:11px">Unsubscribe</a>
  </p>
</div>`,
          text: `You're subscribed!\n\nThanks for joining AI Design Feeds. Every week we curate the best articles at the intersection of AI and design — delivered straight to your inbox.\n\nCheck out the latest stories at https://${domain}\n\nTo unsubscribe: https://${workerDomain}/?unsubscribe=${encodeURIComponent(email)}`,
        }),
      });

      if (!emailRes.ok) {
        const err = await emailRes.text();
        console.error("Resend email API error:", emailRes.status, err);
        return json({ error: "Failed to send confirmation" }, 500, origin);
      }

      return json({ ok: true }, 200, origin);
    } catch (err) {
      console.error("Subscription error:", err);
      return json({ error: "Internal error" }, 500, origin);
    }
  },
};
