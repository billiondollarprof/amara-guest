<!-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved. -->
# AI: where it is used, what it costs, what it never sees

Anthony, 2026-12-30: "the platform is going to be AI powered ... little places,
where AI might be needed", with DeepSeek. The words "AI powered" are on the
flyer, so the first two below are built before the first customer. **None of it
is built yet.** How it plugs in (one brain, any vendor) is OPEN 27.

## 1. Where

1. **Private Opinions:** reads what the guest wrote, replies at once in the
   hotel's voice, and asks whether they would like the manager to reach them
   (OPEN 44).
2. **AI insights:** what guests say most, and how the money is moving, in plain
   words. Our own code does every sum; the AI only writes the words.
3. **Booking website, on request:** a chat on the website, or the hotel's
   WhatsApp, that answers questions and helps with a booking. It reads rooms and
   prices from us and never makes one up. It passes the guest to a person.

## 2. Cost (pages read 2026-12-30)

- DeepSeek Flash, a million tokens (pieces of words): $0.15 in and $0.60 out,
  double at peak hours (02:00 to 05:00 and 07:00 to 11:00 in Lagos, Monday to
  Friday). https://api-docs.deepseek.com/quick_start/pricing
- Our estimate, not measured: an opinion reply reads about 1,500 tokens and
  writes 250, so $5 is about 6,600 replies at peak and 13,300 off peak. A website
  chat reads more each time, so it costs more.
- WhatsApp: each business number gets 1,000 free replies a month, then Meta
  charges for each. https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- WhatsApp refuses general chatbots; one that serves the business's own customers
  is allowed. https://respond.io/blog/whatsapp-general-purpose-chatbots-ban

## 3. Never

- Send a guest's name, phone, room or bill to the AI. DeepSeek's company is in
  China (https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html), and
  each hotel answers for its guests under the Nigeria Data Protection Act 2023. A
  guest may still type one, so our code takes out phone numbers and the names it
  knows before sending. The hotel is told which AI is used.
- Let the AI promise a refund, a discount or a price.
- Leave a guest waiting when it fails: today's written replies take over.
- Spend without a limit: a cap for each hotel each month.
