/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // No anunciar la tecnología del servidor en las cabeceras de respuesta.
  poweredByHeader: false,
  // pdf.js busca el paquete "canvas" en compilaciones de Node; en el navegador no existe.
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
