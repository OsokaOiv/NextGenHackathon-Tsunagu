import { useEffect, useRef } from 'react'
import QRCode from 'qrcode'
import { Topbar } from '../components/Topbar'

// /qr — printable poster. The QR encodes whichever URL is live right now
// (custom domain once DNS is green, otherwise the vercel.app address).
export default function QrPoster() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reportUrl = `${window.location.origin}/r/aichi-parts`

  useEffect(() => {
    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, reportUrl, {
        width: 320,
        margin: 2,
        color: { dark: '#1a5f3f', light: '#ffffff' },
      })
    }
  }, [reportUrl])

  return (
    <div className="container">
      <Topbar title="QR poster" />
      <div className="qr-wrap card">
        <h1>Every problem heard.</h1>
        <p className="muted">Scan to report a problem — in your language, anonymously.</p>
        <canvas ref={canvasRef} />
        <p style={{ fontWeight: 700, wordBreak: 'break-all' }}>{reportUrl}</p>
        <button className="btn btn-outline" onClick={() => window.print()}>
          Print
        </button>
      </div>
    </div>
  )
}