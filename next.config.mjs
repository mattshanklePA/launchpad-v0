/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // SEC-5 (#263): keep true. Keystone has no need for the Image Optimization
    // API (/_next/image), and that feature has carried critical advisories in
    // several framework versions. Off is the safe setting.
    // Guarded by lib/next-config.test.ts.
    unoptimized: true,
  },
}

export default nextConfig