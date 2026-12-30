# Sonic Transcriptions (sonictranscriptions.com)

Static rebuild of the old WordPress/Divi site with [11ty](https://www.11ty.dev/), hosted on a Cloudflare Worker with static assets. Built from the MediaFresh template (`mfresh1969/hawkeselectrical`).

| What | Where |
|---|---|
| Phone, email, menu, upload widget, Turnstile site key | `src/_data/site.json` |
| Testimonials | `src/_data/testimonials.json` |
| Sample PDFs | `src/assets/docs/` |
| Pages | `src/*.njk` |
| Look and feel | `src/assets/css/site.css` |
| Old URL redirects / headers | `src/static/_redirects`, `src/static/_headers` |
| Where contact emails go, canonical host | `vars` in `wrangler.jsonc` |

Push to `main` and Cloudflare rebuilds and deploys in about a minute. Locally: `npm install`, then `npm start` or `npm run preview` (with the Worker).

Mail for the domain stays on 20i StackMail: its MX, SPF, DMARC and StackMail CNAMEs are DNS-only records in the Cloudflare zone. `CONTACT_TO` must be a verified destination address.

## Status

Preview only. Go live once the Cloudflare zone is active: onboard Email Sending, delete the old 20i website A/AAAA records (@, www, *), uncomment `routes` in `wrangler.jsonc`, push, turn on Always Use HTTPS. Mail stays on 20i, so keep the 20i package.
