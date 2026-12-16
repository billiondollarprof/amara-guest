// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * test-pms/page.ts: the test booking system's page and its script (BUILD
 * B.4). Plain HTML, no framework, so it stays one small Worker.
 *
 * Why: a person testing the hook picks what happened (a booking, a cancel,
 * a check in, a check out), presses Send, and reads the hook's answer in
 * plain words. Each answer is listed, newest first.
 *
 * Never: keep the key anywhere but the box on the page (no storage, no
 * address); put a guest's name or phone in the list of answers; write text
 * from an answer onto the page as code (textContent only).
 */

// 1. The page.
export const PAGE = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Test booking system, AmaraGuest testing</title>
<style>
  :root { --emerald:#0f3b2e; --deep:#0a2e23; --ivory:#f6f1e7; --ink:#1d2621; --gold:#a9822c; --line:#e2d9c6; }
  * { box-sizing:border-box; }
  body { margin:0; font:16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background:var(--ivory); color:var(--ink); }
  header { background:linear-gradient(180deg,#0a2e23,#051f17); color:#fff; padding:18px 20px; }
  header h1 { margin:0; font:600 20px/1.3 Georgia, serif; }
  header p { margin:4px 0 0; font-size:14px; color:rgba(255,255,255,.72); }
  main { max-width:720px; margin:0 auto; padding:20px 16px 48px; }
  section { background:#fff; border:1px solid var(--line); border-radius:14px; padding:18px; margin-bottom:18px; }
  h2 { margin:0 0 12px; font:600 17px/1.3 Georgia, serif; color:var(--emerald); }
  label { display:block; font-size:14px; font-weight:600; margin:12px 0 4px; }
  input, select { width:100%; font:inherit; padding:10px 12px; border:1px solid #cfc5b0; border-radius:10px; background:#fff; color:var(--ink); }
  input:focus, select:focus { outline:2px solid var(--gold); outline-offset:1px; }
  .row { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
  .row label { margin-top:12px; }
  .hint { font-size:13px; color:#5d6a62; margin:4px 0 0; }
  .buttons { display:flex; gap:10px; flex-wrap:wrap; margin-top:18px; }
  button { font:600 15px/1 system-ui, sans-serif; padding:12px 18px; border-radius:10px; border:1px solid var(--emerald); cursor:pointer; min-height:44px; }
  .send { background:var(--emerald); color:#fff; }
  .plain { background:#fff; color:var(--emerald); }
  button:disabled { opacity:.6; cursor:default; }
  ol { list-style:none; margin:0; padding:0; }
  li { border-top:1px solid var(--line); padding:10px 0; }
  li:first-child { border-top:0; }
  .word { font-weight:700; }
  .good { color:#1f6b45; }
  .bad { color:#9b2c2c; }
  .meta { font-size:13px; color:#5d6a62; }
  [hidden] { display:none !important; }
  @media (max-width:420px) { .row { grid-template-columns:1fr; gap:0; } }
</style>
</head>
<body>
<header>
  <h1>Test booking system</h1>
  <p>Sends bookings to AmaraGuest testing, the way a hotel’s own system would.</p>
</header>
<main>
  <section aria-labelledby="key-h">
    <h2 id="key-h">The hotel’s key</h2>
    <label for="key">Key from Details, Booking system</label>
    <input id="key" type="password" autocomplete="off" spellcheck="false" placeholder="agh_...">
    <p class="hint">Used only for this page’s sends. Never kept.</p>
  </section>
  <section aria-labelledby="msg-h">
    <h2 id="msg-h">What happened</h2>
    <label for="event">Event</label>
    <select id="event">
      <option value="booking">A booking, or a change to one</option>
      <option value="cancel">A cancel</option>
      <option value="check_in">A check in</option>
      <option value="check_out">A check out</option>
    </select>
    <label for="id">Booking reference</label>
    <input id="id" autocomplete="off">
    <p class="hint">The same reference every time this booking is spoken of.</p>
    <div id="walkin-row" hidden>
      <label><input id="walkin" type="checkbox" style="width:auto;margin-right:8px">A walk in, made today</label>
    </div>
    <div id="guest">
      <div class="row">
        <div><label for="name">Guest’s name</label><input id="name" autocomplete="off" value="Test Guest"></div>
        <div><label for="phone">Phone</label><input id="phone" autocomplete="off" inputmode="tel" value="08030000000"></div>
      </div>
      <div class="row">
        <div><label for="room">Room</label><input id="room" autocomplete="off" value="101"></div>
        <div><label for="room_type">Or the room type</label><input id="room_type" autocomplete="off" placeholder="Deluxe"></div>
      </div>
      <div class="row">
        <div id="arrives-box"><label for="arrives">Arrives</label><input id="arrives" type="date"></div>
        <div id="paid-box"><label for="paid">Paid so far</label><input id="paid" autocomplete="off" inputmode="decimal" placeholder="120000"></div>
      </div>
      <label for="leaves">Leaves</label>
      <input id="leaves" type="date">
    </div>
    <div class="buttons">
      <button class="send" id="send" type="button">Send</button>
      <button class="plain" id="fresh" type="button">New reference</button>
    </div>
  </section>
  <section aria-labelledby="ans-h">
    <h2 id="ans-h">Answers</h2>
    <p class="meta" id="empty">Nothing sent yet.</p>
    <ol id="answers" aria-live="polite"></ol>
  </section>
</main>
<script src="/app.js"></script>
</body>
</html>
`

// 2. The script.
export const SCRIPT = `'use strict'
var MEANING = {
  ok: 'Done.',
  same: 'Nothing changed: AmaraGuest already had this.',
  already: 'Already done: a repeat is safe.',
  unknown_key: 'No such key, or it was stopped.',
  busy: 'Too many messages this minute. Wait and send again.',
  bad_event: 'The message was not understood.',
  bad_id: 'The booking reference is missing or too long.',
  bad_name: 'The guest’s name is missing or too long.',
  bad_phone: 'The phone number is not a phone number.',
  bad_days: 'The dates do not make sense.',
  bad_room: 'The room is missing.',
  unknown_room: 'This hotel has no room by that number.',
  unknown_room_type: 'This hotel has no room type by that name.',
  no_room_free: 'Every room of that type is taken for those days.',
  room_type_mismatch: 'That room is not of that room type.',
  bad_paid: 'The amount paid is not a number.',
  unknown_booking: 'There is no booking with that reference.',
  room_booked: 'That room is booked for those nights.',
  room_occupied: 'Someone is in that room now.',
  closed: 'This booking is already closed.',
  not_today: 'This booking is not for today.',
  refused: 'AmaraGuest refused it.',
  bad_key: 'That is not a key: it starts agh_ and has 64 letters and numbers after.',
  bad_form: 'Fill in the event and the booking reference.',
  slow_down: 'Too many sends from here. Wait a minute.',
  no_answer: 'No answer came back.',
  server_error: 'Something went wrong. Try again.',
  not_set_up: 'The testing site has no database key yet.',
}
var GOOD = { ok: 1, same: 1, already: 1 }
function $(id) { return document.getElementById(id) }
function day(offset) {
  var d = new Date(); d.setDate(d.getDate() + offset)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
function fresh() { $('id').value = 'TEST-' + Math.random().toString(36).slice(2, 8).toUpperCase() }
function shape() {
  var e = $('event').value
  $('walkin-row').hidden = e !== 'check_in'
  $('guest').hidden = !(e === 'booking' || (e === 'check_in' && $('walkin').checked))
  $('arrives-box').hidden = e !== 'booking'
  $('paid-box').hidden = e !== 'booking'
}
function message() {
  var e = $('event').value
  var m = { event: e, id: $('id').value }
  if (e === 'booking' || (e === 'check_in' && $('walkin').checked)) {
    m.name = $('name').value; m.phone = $('phone').value; m.room = $('room').value; m.room_type = $('room_type').value; m.leaves = $('leaves').value
    if (e === 'booking') m.arrives = $('arrives').value
    if (e === 'booking' && $('paid').value) m.paid = $('paid').value
  }
  return m
}
function show(m, answer) {
  $('empty').hidden = true
  var li = document.createElement('li')
  var top = document.createElement('div')
  var word = document.createElement('span')
  word.className = 'word ' + (GOOD[answer.result] ? 'good' : 'bad')
  word.textContent = answer.result
  top.appendChild(word)
  top.appendChild(document.createTextNode(' ' + (MEANING[answer.result] || '')))
  var meta = document.createElement('div')
  meta.className = 'meta'
  meta.textContent = new Date().toLocaleTimeString('en-GB') + ', ' + m.event.replace('_', ' ') + ', ' + m.id +
    (m.room ? ', room ' + m.room : '') + ', status ' + answer.status
  li.appendChild(top); li.appendChild(meta)
  $('answers').insertBefore(li, $('answers').firstChild)
}
function send() {
  var m = message()
  $('send').disabled = true
  fetch('/send', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: $('key').value, message: m }) })
    .then(function (r) { return r.json() })
    .catch(function () { return { status: 0, result: 'no_answer' } })
    .then(function (a) { show(m, a); $('send').disabled = false })
}
$('arrives').value = day(0); $('leaves').value = day(2); fresh(); shape()
$('event').addEventListener('change', shape)
$('walkin').addEventListener('change', shape)
$('fresh').addEventListener('click', fresh)
$('send').addEventListener('click', send)
`
