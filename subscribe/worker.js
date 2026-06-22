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

function htmlResponse(body) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html;charset=utf-8" },
  });
}

const UNSUBSCRIBE_PAGE = `<!DOCTYPE html>
<html><body style="font-family:sans-serif;padding:40px;text-align:center">
<h2>You've been unsubscribed.</h2>
<p style="color:#555">Sorry to see you go.</p>
<p style="color:#999;font-size:13px">If this was a mistake, subscribe again at <a href="https://aidesignfeeds.com">aidesignfeeds.com</a>.</p>
</body></html>`;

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
      if (unsubEmail && env.KV) {
        try {
          await env.KV.delete("sub:" + unsubEmail.trim().toLowerCase());
        } catch (err) {
          console.error("Unsubscribe KV error:", err);
        }
      }
      return htmlResponse(UNSUBSCRIBE_PAGE);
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

    const domain = env.DOMAIN || "aidesignfeeds.com";

    try {
      if (env.KV) {
        await env.KV.put("sub:" + email, JSON.stringify({ email, subscribedAt: new Date().toISOString() }));
      }

      await env.EMAIL.send({
        to: email,
        from: { email: "newsletter@" + domain, name: "AI Design Feeds" },
        subject: "Welcome to AI Design Feeds!",
        html: `<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px">
  <h1 style="font-size:22px;margin:0 0 8px">You're subscribed!</h1>
  <p style="color:#555;line-height:1.6;margin:0 0 24px">
    Thanks for joining AI Design Feeds. Every week we curate the best articles at the intersection of AI and design — delivered straight to your inbox.
  </p>
  <p style="color:#555;line-height:1.6;margin:0 0 24px">
    In the meantime, check out the latest stories at <a href="https://${domain}" style="color:#0066cc">${domain}</a>.
  </p>
  <hr style="border:none;border-top:1px solid #eee;margin:24px 0" />
  <p style="color:#aaa;font-size:12px;margin:0">
    AI Design Feeds &middot; Curating the best of AI + Design<br/>
    <a href="https://subscribe.${domain}/?unsubscribe=${encodeURIComponent(email)}" style="color:#999;font-size:11px">Unsubscribe</a>
  </p>
</div>`,
        text: "You're subscribed!\n\nThanks for joining AI Design Feeds. Every week we curate the best articles at the intersection of AI and design — delivered straight to your inbox.\n\nCheck out the latest stories at https://" + domain + "\n\nTo unsubscribe: https://subscribe." + domain + "/?unsubscribe=" + encodeURIComponent(email),
      });

      return json({ ok: true }, 200, origin);
    } catch (err) {
      console.error("Subscription error:", err);
      return json({ error: "Internal error" }, 500, origin);
    }
  },
};
