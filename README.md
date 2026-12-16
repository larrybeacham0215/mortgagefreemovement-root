# Mortgage Free Movement — root site

Static GitHub Pages site for **mortgagefreemovement.com** (homeowner book /
free-class site). The Remote MPA funnel lives separately at
join.mortgagefreemovement.com in the `mortgagefreemovement` repo.

- `index.html` — free on-demand class registration + The FLIP Method book ($4.99 PDF, optional $12 audiobook)
- `checkout/` — posts to Supabase Edge Function `create-checkout` (Stripe)
- `upsell/` — optional $37 companion course via Edge Function `upsell`
- `order-thank-you/`, `access/` — delivery via Edge Function `access`
- Lead form posts to Edge Function `root-lead` (source `root`; source in `supabase/functions/root-lead/`)
- `assets/config.js` holds only the public Supabase URL + publishable key. Secrets live in Supabase. Never commit secrets.
- Custom domain in `CNAME`: mortgagefreemovement.com (www CNAMEs to larrybeacham0215.github.io; root A records point at GitHub Pages).

Education only — not a lender. No payoff/savings/income guarantees.
