// Mortgage Free Movement, mortgagefreemovement.com public configuration.
// The publishable key is browser-safe by design; lead capture and checkout run
// through Supabase Edge Functions, which hold all secrets server-side.
// NEVER put a service-role/secret key, Stripe secret, or Brevo API key here.
window.MFM_CONFIG = {
  SUPABASE_URL: "https://myanlehtftniumeemlhr.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_j8B1tHtioL7o3Xrv3AYsdw_KFp3y8Qb",
  LEAD_FUNCTION: "root-lead",
  SOURCE: "root",
  // Meta Pixel ID. Leave empty to keep the Meta Pixel and Conversions API switched off.
  META_PIXEL_ID: "4582777108602144"
};
