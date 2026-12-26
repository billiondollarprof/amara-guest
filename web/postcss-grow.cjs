// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * postcss-grow.cjs: at build time, turns every px in the staff screens' styles
 * into rem (a share of the page's base size), so one base size makes the whole
 * app grow with a big screen. The base size is in app/globals.css, part 3.
 *
 * Why: Anthony, 2026-12-26: "the sizes of the button, the appearance of the
 * dashboard, and all sections actually adapt to the screen size, no matter
 * how big it is". Styles are still written in px, as a designer thinks: 16px
 * is 1rem, so nothing changes while the base is 16.
 *
 * Never: touch the TV's or the guest's phone page's styles, a hairline of 1px,
 * or the widths in @media (those are about the screen, not the design).
 */
const GROWS = /\(staff\)|[\\/]lib[\\/]/

module.exports = () => ({
  postcssPlugin: 'amara-grow',
  Once(root) {
    const file = root.source?.input?.file ?? root.source?.input?.from ?? ''
    if (!GROWS.test(file)) return
    root.walkDecls((decl) => {
      if (!decl.value.includes('px') || decl.value.includes('url(')) return
      decl.value = decl.value.replace(/(?<![\w.#-])(-?)(\d*\.?\d+)px\b/g, (all, minus, n) =>
        Number(n) <= 1 ? all : `${minus}${Number((n / 16).toFixed(5))}rem`,
      )
    })
  },
})
module.exports.postcss = true
