// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/scan/camera.ts: the phone's camera, reading a square (QR) code.
 *
 * Why: Anthony, 2026-12-30: "Is there no button that says scan to pair TV".
 * Modelled on AmaraMed's barcode reader (web/lib/find/camera.ts there). An
 * iPhone's browser cannot read a code by itself, so the app brings its own
 * reader: jsqr (free and open source, Apache-2.0), plain JavaScript, so our
 * security policy stays as strict as it was. It comes down only the first time
 * somebody scans.
 *
 * Never: keep or send a picture. Each one is read on the phone and dropped.
 */
export type CameraProblem = 'not allowed' | 'none' | 'failed'

// Big enough to read a TV from across a room, small enough for an old phone.
const LONGEST_SIDE = 900

// Shows the camera in `video` and tells onCode each code it reads, until
// onCode answers true ("that is the one"). Answers the way to stop it.
export function startCamera(
  video: HTMLVideoElement,
  onCode: (code: string) => boolean,
  onProblem: (problem: CameraProblem) => void,
): () => void {
  let stopped = false
  let stream: MediaStream | null = null
  const stop = () => {
    stopped = true
    stream?.getTracks().forEach((track) => track.stop())
    video.srcObject = null
  }

  async function run() {
    // ===== 1. The camera at the back ==========================================
    if (!navigator.mediaDevices?.getUserMedia) return onProblem('none')
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      })
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      if (!stopped)
        onProblem(
          name === 'NotAllowedError' ? 'not allowed' : name === 'NotFoundError' ? 'none' : 'failed',
        )
      return
    }
    // Closed while the phone was asking for permission.
    if (stopped) return stop()

    try {
      video.srcObject = stream
      await video.play()
      const { default: read } = await import('jsqr')

      // ===== 2. Look again and again, until it is one of ours =================
      const canvas = document.createElement('canvas')
      const pen = canvas.getContext('2d', { willReadFrequently: true })
      while (!stopped && pen) {
        if (video.videoWidth > 0) {
          const size = Math.min(1, LONGEST_SIDE / Math.max(video.videoWidth, video.videoHeight))
          canvas.width = Math.round(video.videoWidth * size)
          canvas.height = Math.round(video.videoHeight * size)
          pen.drawImage(video, 0, 0, canvas.width, canvas.height)
          const { data, width, height } = pen.getImageData(0, 0, canvas.width, canvas.height)
          const found = read(data, width, height, { inversionAttempts: 'dontInvert' })
          if (found?.data && onCode(found.data)) {
            navigator.vibrate?.(60)
            return stop()
          }
        }
        await new Promise((next) => setTimeout(next, 100))
      }
    } catch {
      if (stopped) return
      stop()
      onProblem('failed')
    }
  }
  void run()
  return stop
}
