/** @type {import('next').NextConfig} */
const nextConfig = {
  // Proxied URLs must keep their trailing slash exactly as the target site has it,
  // otherwise relative links on the page resolve to the wrong folder.
  skipTrailingSlashRedirect: true,
  poweredByHeader: false,
};

export default nextConfig;
