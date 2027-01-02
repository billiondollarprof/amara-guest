// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
// eslint.config.mjs: the lint rules (checks that catch common mistakes) for
// the web app. Next.js's own recommended set, unchanged.
import next from 'eslint-config-next'

const config = [...next, { ignores: ['.next/**', 'out/**', 'public/webp/**', 'next-env.d.ts'] }]

export default config
