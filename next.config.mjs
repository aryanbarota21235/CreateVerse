/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  trailingSlash: false,
  compress: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
    // Keep pages the browser already loaded (or prefetched) for a minute, so moving between
    // admin pages is instant. Saving anything in the admin calls router.refresh(), which clears it.
    staleTimes: { dynamic: 60 },
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },
  async headers() {
    // Browser-side protection for every page: no framing by other sites (clickjacking), no
    // guessing file types (an upload served as a picture stays a picture), HTTPS only, and no
    // full addresses (with private link tokens) sent to other sites.
    const everywhere = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    ];
    // Admin pages and data: never kept by a shared cache or shown in search results.
    const privateOnly = [
      { key: "Cache-Control", value: "private, no-store" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ];
    return [
      { source: "/:path*", headers: everywhere },
      { source: "/admin", headers: privateOnly },
      { source: "/admin/:path*", headers: privateOnly },
      { source: "/api/admin/:path*", headers: privateOnly },
    ];
  },
  async redirects() {
    return [
      // The old Review Studio address now lives in the admin panel
      { source: "/review-studio", destination: "/admin/clients", permanent: true },
      { source: "/get-google-reviews", destination: "/services/google-review-qr", permanent: true },
      {
        source: "/work",
        destination: "https://www.createverse.in/clients",
        permanent: true,
      },
      {
        source: "/portfolio",
        destination: "https://www.createverse.in/clients",
        permanent: true,
      },
      {
        source: "/case-studies",
        destination: "https://www.createverse.in/clients",
        permanent: true,
      },
      {
        source: "/case-study",
        destination: "https://www.createverse.in/clients",
        permanent: true,
      },
      {
        source: "/academy",
        destination: "https://www.createverse.in/learn-digital-marketing",
        permanent: true,
      },
      {
        source: "/courses",
        destination: "https://www.createverse.in/learn-digital-marketing",
        permanent: true,
      },
      {
        source: "/course",
        destination: "https://www.createverse.in/learn-digital-marketing",
        permanent: true,
      },
      {
        source: "/training",
        destination: "https://www.createverse.in/learn-digital-marketing",
        permanent: true,
      },
      {
        source: "/digital-marketing-course",
        destination: "https://www.createverse.in/learn-digital-marketing",
        permanent: true,
      },
      {
        source: "/digital-marketing-institute",
        destination: "https://www.createverse.in/learn-digital-marketing",
        permanent: true,
      },
      {
        source: "/aditya-surjewala",
        destination: "https://www.createverse.in/clients/aditya-surjewala",
        permanent: true,
      },
      {
        source: "/randeep-singh-surjewala",
        destination: "https://www.createverse.in/clients/randeep-singh-surjewala",
        permanent: true,
      },
      {
        source: "/kewal-singh-dhillon",
        destination: "https://www.createverse.in/clients/kewal-singh-dhillon",
        permanent: true,
      },
      {
        source: "/gurkirat-singh-kotli",
        destination: "https://www.createverse.in/clients/gurkirat-singh-kotli",
        permanent: true,
      },
      {
        source: "/shamsher-singh-gogi",
        destination: "https://www.createverse.in/clients/shamsher-singh-gogi",
        permanent: true,
      },
      {
        source: "/pritpal-singh-pannu",
        destination: "https://www.createverse.in/clients/pritpal-singh-pannu",
        permanent: true,
      },
      {
        source: "/bhupinder-lather",
        destination: "https://www.createverse.in/clients/bhupinder-lather",
        permanent: true,
      },
      {
        source: "/clients/rajiv-mamuram-gonder",
        destination: "https://www.createverse.in/clients",
        permanent: true,
      },
      {
        source: "/rajiv-mamuram-gonder",
        destination: "https://www.createverse.in/clients",
        permanent: true,
      },
      {
        source: "/rajiv-mamuram-gondar",
        destination: "https://www.createverse.in/clients",
        permanent: true,
      },
      {
        source: "/umesh-sharma",
        destination: "https://www.createverse.in/clients/umesh-sharma",
        permanent: true,
      },
      {
        source: "/subhash-sudha",
        destination: "https://www.createverse.in/clients/subhash-sudha",
        permanent: true,
      },
      // Old-site entry points still in Google's index (Search Console: 404 / 403)
      {
        source: "/index.html",
        destination: "https://www.createverse.in",
        permanent: true,
      },
      {
        source: "/index.php",
        destination: "https://www.createverse.in",
        permanent: true,
      },
      // Legacy service URLs from the previous site (still in Google's index, currently 404)
      {
        source: "/Google-Ads",
        destination: "https://www.createverse.in/services/google-ads",
        permanent: true,
      },
      {
        source: "/google-ads",
        destination: "https://www.createverse.in/services/google-ads",
        permanent: true,
      },
      {
        source: "/seo",
        destination: "https://www.createverse.in/services/seo",
        permanent: true,
      },
      {
        source: "/SEO",
        destination: "https://www.createverse.in/services/seo",
        permanent: true,
      },
      {
        source: "/social-media-marketing",
        destination: "https://www.createverse.in/services/social-media-marketing",
        permanent: true,
      },
      {
        source: "/Social-Media-Marketing",
        destination: "https://www.createverse.in/services/social-media-marketing",
        permanent: true,
      },
      {
        source: "/web-development",
        destination: "https://www.createverse.in/services/web-development",
        permanent: true,
      },
      {
        source: "/Web-Development",
        destination: "https://www.createverse.in/services/web-development",
        permanent: true,
      },
      {
        source: "/lead-generation",
        destination: "https://www.createverse.in/services/lead-generation",
        permanent: true,
      },
      {
        source: "/Lead-Generation",
        destination: "https://www.createverse.in/services/lead-generation",
        permanent: true,
      },
      // Duplicate practice page consolidated into the Meta ads page
      {
        source: "/services/paid-social",
        destination: "https://www.createverse.in/services/social-media-paid-ads",
        permanent: true,
      },
      {
        source: "/seo-company-karnal",
        destination: "https://www.createverse.in/services/seo",
        permanent: true,
      },
      {
        source: "/seo-services-karnal",
        destination: "https://www.createverse.in/services/seo",
        permanent: true,
      },
      {
        source: "/google-ads-agency-karnal",
        destination: "https://www.createverse.in/services/google-ads",
        permanent: true,
      },
      // Regional Hub & City Keyword Redirects (Direct to Canonical https://www.createverse.in/locations/[city])
      {
        source: "/haryana",
        destination: "https://www.createverse.in/locations",
        permanent: true,
      },
      // Karnal is the HQ: the homepage is the Karnal landing page, so the old
      // /locations/karnal duplicate and every Karnal keyword URL consolidate into it.
      {
        source: "/locations/karnal",
        destination: "https://www.createverse.in",
        permanent: true,
      },
      {
        source: "/karnal",
        destination: "https://www.createverse.in",
        permanent: true,
      },
      {
        source: "/digital-marketing-agency-karnal",
        destination: "https://www.createverse.in",
        permanent: true,
      },
      {
        source: "/best-digital-marketing-agency-karnal",
        destination: "https://www.createverse.in",
        permanent: true,
      },
      {
        source: "/panipat",
        destination: "https://www.createverse.in/locations/panipat",
        permanent: true,
      },
      {
        source: "/digital-marketing-agency-panipat",
        destination: "https://www.createverse.in/locations/panipat",
        permanent: true,
      },
      {
        source: "/best-digital-marketing-agency-panipat",
        destination: "https://www.createverse.in/locations/panipat",
        permanent: true,
      },
      {
        source: "/kurukshetra",
        destination: "https://www.createverse.in/locations/kurukshetra",
        permanent: true,
      },
      {
        source: "/digital-marketing-agency-kurukshetra",
        destination: "https://www.createverse.in/locations/kurukshetra",
        permanent: true,
      },
      {
        source: "/best-digital-marketing-agency-kurukshetra",
        destination: "https://www.createverse.in/locations/kurukshetra",
        permanent: true,
      },
      {
        source: "/kaithal",
        destination: "https://www.createverse.in/locations/kaithal",
        permanent: true,
      },
      {
        source: "/digital-marketing-agency-kaithal",
        destination: "https://www.createverse.in/locations/kaithal",
        permanent: true,
      },
      {
        source: "/best-digital-marketing-agency-kaithal",
        destination: "https://www.createverse.in/locations/kaithal",
        permanent: true,
      },
      {
        source: "/jind",
        destination: "https://www.createverse.in/locations/jind",
        permanent: true,
      },
      {
        source: "/digital-marketing-agency-jind",
        destination: "https://www.createverse.in/locations/jind",
        permanent: true,
      },
      {
        source: "/best-digital-marketing-agency-jind",
        destination: "https://www.createverse.in/locations/jind",
        permanent: true,
      },
      {
        source: "/yamunanagar",
        destination: "https://www.createverse.in/locations/yamunanagar",
        permanent: true,
      },
      {
        source: "/jagadhri",
        destination: "https://www.createverse.in/locations/yamunanagar",
        permanent: true,
      },
      {
        source: "/digital-marketing-agency-yamunanagar",
        destination: "https://www.createverse.in/locations/yamunanagar",
        permanent: true,
      },
      {
        source: "/best-digital-marketing-agency-yamunanagar",
        destination: "https://www.createverse.in/locations/yamunanagar",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
