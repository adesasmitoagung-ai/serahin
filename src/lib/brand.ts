/** Platform brand. Configurable so enterprise tenants can be white-labelled later. */
export const brand = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "serahin.ai",
  tagline: process.env.NEXT_PUBLIC_BRAND_TAGLINE ?? "Serahkan kerjaan ke tim AI Anda",
};
