// Cloudflare Worker for a static 11ty site.
// Static files in _site are served by Workers Static Assets (env.ASSETS).
// Every request passes through here first so the domain can be redirected to its canonical host
// (CANONICAL_HOST, e.g. www.example.com; other hostnames such as workers.dev previews are left alone).
//
// POST /api/contact  ->  checks Turnstile + honeypot, then emails the site owner.
//
// Config (wrangler.jsonc "vars"):  CONTACT_TO, CONTACT_FROM, SITE_NAME, CANONICAL_HOST, THANKS_PATH,
//   CONTACT_BCC (optional, comma-separated; on the free plan each must be a verified destination address)
// Secret (dashboard or `wrangler secret put`):  TURNSTILE_SECRET
// Binding: EMAIL (send_email)

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

const clean = (v, max) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const isEmail = (v) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);

async function verifyTurnstile(token, ip, secret) {
  if (!secret) return true; // Turnstile not configured yet (local dev)
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token || "");
  if (ip) form.append("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  const out = await res.json().catch(() => ({}));
  return out.success === true;
}

// Where to send people back to after a no-JS submit: the page they came from, if it is a local path.
function thanksPath(form, env) {
  const p = clean(form?.get("page"), 200);
  return /^\/[a-z0-9\/-]*$/i.test(p) ? p : env.THANKS_PATH || "/";
}

async function handleContact(request, env) {
  const wantsJson = (request.headers.get("accept") || "").includes("application/json");
  const fail = (error, status = 400) =>
    wantsJson ? json({ ok: false, error }, status) : new Response(error, { status });

  let form;
  try {
    form = await request.formData();
  } catch {
    return fail("Invalid form submission.");
  }

  // Honeypot: pretend success so bots learn nothing.
  if (clean(form.get("website"), 200)) return wantsJson ? json({ ok: true }) : Response.redirect(new URL(thanksPath(form, env) + "?sent=1#contact-form", request.url), 303);

  const name = clean(form.get("name"), 200);
  const email = clean(form.get("email"), 320);
  const phone = clean(form.get("phone"), 40);
  const message = clean(form.get("message"), 5000);
  if (!isEmail(email)) return fail("Please enter a valid email address.");
  if (!message) return fail("Please enter a message.");

  const ok = await verifyTurnstile(
    form.get("cf-turnstile-response"),
    request.headers.get("cf-connecting-ip"),
    env.TURNSTILE_SECRET,
  );
  if (!ok) return fail("Please complete the spam check and try again.", 403);

  const site = env.SITE_NAME || new URL(request.url).hostname;
  const bcc = String(env.CONTACT_BCC || "").split(",").map((a) => a.trim()).filter(Boolean);
  try {
    await env.EMAIL.send({
      to: env.CONTACT_TO,
      ...(bcc.length ? { bcc } : {}),
      from: { email: env.CONTACT_FROM, name: site },
      replyTo: name ? { email, name } : email,
      subject: `Website enquiry from ${name || email}`,
      text: `New message from the contact form on ${site}\n\nName: ${name || "(not given)"}\nEmail: ${email}\n${phone ? `Phone: ${phone}\n` : ""}Page: ${clean(form.get("page"), 200) || "(unknown)"}\n\n${message}\n`,
    });
  } catch (err) {
    console.error("send failed", err && (err.code || err.message));
    return fail("Sorry, your message could not be sent. Please try again later.", 502);
  }

  return wantsJson ? json({ ok: true }) : Response.redirect(new URL(thanksPath(form, env) + "?sent=1#contact-form", request.url), 303);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const canonical = env.CANONICAL_HOST;
    if (canonical && url.hostname !== canonical &&
        url.hostname.replace(/^www\./, "") === canonical.replace(/^www\./, "")) {
      url.hostname = canonical;
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === "/api/contact") {
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
      return handleContact(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
