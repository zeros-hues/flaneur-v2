import { buildNextMediaConfig, mediaStagingEnabled } from './lib/media/packaging-config.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = buildNextMediaConfig({
  root: process.cwd(),
  // Default-off: ordinary builds never stage or trace decoder-runtime assets.
  stageMediaDecoder: mediaStagingEnabled(process.env),
});

export default nextConfig;
