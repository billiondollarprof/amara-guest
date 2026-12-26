// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
// postcss.config.mjs: runs postcss-grow.cjs over the styles (see its header).
// Never: add a plugin that changes the TV's styles without a look at a TV.
import path from 'node:path'

// The whole path: the build does not look beside this file.
const here = process.cwd().endsWith('web') ? process.cwd() : path.join(process.cwd(), 'web')
const config = { plugins: { [path.join(here, 'postcss-grow.cjs')]: {} } }

export default config
