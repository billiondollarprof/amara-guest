// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * (staff)/layout.tsx: the frame for every screen hotel staff use.
 *
 * Why: these screens need to know who is signed in; the public pages (the
 * landing page, the guest's Private Opinions page, the TV) do not, so the
 * sign in code is only loaded here.
 */
import { AuthProvider } from '@/lib/auth/session'

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-staff: these screens grow with a big screen (globals.css, part 3).
    <div data-staff="" style={{ display: 'contents' }}>
      <AuthProvider>{children}</AuthProvider>
    </div>
  )
}
