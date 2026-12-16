// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/long.mjs: the same made up hotel or restaurant, with big money
 * and long names, so a layout that only fits short ones is caught.
 *
 * Why: Anthony, 2026-12-16 (OPEN 60): "₦1,383,500" broke onto a second line
 * at the top of In house. The checks had only ever seen ₦240,000.
 *
 * How: wraps a stand-in's answer and changes what it sends back. Every
 * amount is 37 times bigger (₦120,000 a night becomes ₦4,440,000), and
 * every name gets a long second part.
 *
 * Never: change what a stand-in decides, only what it shows.
 */
const LONGER = ' Oluwaseyifunmi-Adebayo'
const MONEY = /(_minor|^amount|^total)$/
const NAMES = /^(name|guest_name|full_name|guest)$/

function stretch(value, key = '') {
  if (Array.isArray(value)) return value.map((item) => stretch(item))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = stretch(v, k)
    return out
  }
  if (typeof value === 'number' && MONEY.test(key)) return value * 37
  if (typeof value === 'string' && NAMES.test(key) && value.length > 0) return value + LONGER
  return value
}

// answer: a stand-in's route handler. Gives one that sends long values.
export function longValues(answer) {
  return (route) =>
    answer({
      request: () => route.request(),
      fulfill: (reply) => {
        let body = reply.body
        try {
          body = JSON.stringify(stretch(JSON.parse(reply.body)))
        } catch {
          // Not JSON: sent as it is.
        }
        return route.fulfill({ ...reply, body })
      },
    })
}
