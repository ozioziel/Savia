import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { encode } from 'uqr'
import { Camera, Check, Copy, ExternalLink, ImageUp, KeyRound, Loader2, QrCode, ScanLine, TriangleAlert } from 'lucide-react'
import { Dialog } from './ui'
import { useQr } from '../data/qr'
import { useDemo } from '../data/store'
import { explorerTx, walletAddress } from '../data/solana'
import { buildPayUrl, normalizeAmount, parsePayUrl, shortAddress, toBaseUnits, type PayRequest } from '../lib/solanaPay'

/*
  Pagos con QR para quien no viene del mundo blockchain.
  · Cobrar: muestra un QR de Solana Pay (USDC de Devnet) hacia tu wallet. Lo lee Savia o Phantom/Solflare.
  · Pagar: escanea un QR de cobro con la cámara (o una foto, o el enlace) y paga en USDC desde la
    wallet embebida de Pollar creada con Google: sin extensiones, sin frase secreta.
  El puente con Pollar (`bridge`) lo inyecta PollarWallet; sin clave de Pollar, `bridge` es null y
  el cobro sigue funcionando con la wallet de navegador o la del proveedor demo.
*/

const MINT = import.meta.env.VITE_SOLANA_MINT as string | undefined
const DEMO_SELLER = import.meta.env.VITE_DEMO_SELLER_WALLET as string | undefined

export interface PollarBridge {
  /** Sesión iniciada y wallet de Solana lista. */
  ready: boolean
  address: string | null
  /** Abre el inicio de sesión de Pollar (Google) y vuelve a este diálogo al terminar. */
  login: () => void
  /** Transferencia SPL desde la wallet embebida. `baseUnits` en la unidad mínima del token. */
  pay: (destination: string, baseUnits: string, mint: string) => Promise<{ hash: string; pending: boolean }>
}

export default function QrPayments({ bridge }: { bridge: PollarBridge | null }) {
  const mode = useQr((s) => s.mode)
  const close = useQr((s) => s.close)
  const { t } = useTranslation()
  if (!mode) return null
  return createPortal(
    <Dialog open onClose={close} title={t(mode === 'cobrar' ? 'qr.cobrarT' : 'qr.pagarT')}>
      {mode === 'cobrar' ? <Cobrar bridge={bridge} /> : <Pagar bridge={bridge} />}
    </Dialog>,
    document.body,
  )
}

/* ─────────── Cobrar ─────────── */

function Cobrar({ bridge }: { bridge: PollarBridge | null }) {
  const { t } = useTranslation()
  // Selectores separados: en zustand 5 un objeto nuevo por render provoca un bucle de renders.
  const presetAmount = useQr((s) => s.amount)
  const presetMemo = useQr((s) => s.memo)
  const role = useDemo((s) => s.role)
  const [amount, setAmount] = useState(presetAmount)
  const [memo, setMemo] = useState(presetMemo)
  const [phantom, setPhantom] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { void walletAddress(false).then(setPhantom).catch(() => setPhantom(null)) }, [])

  // Prioridad: wallet de Google (Pollar) → wallet de navegador conectada → wallet del proveedor demo.
  const source = bridge?.address ? { address: bridge.address, label: t('qr.walletGoogle') }
    : phantom ? { address: phantom, label: t('qr.walletPhantom') }
    : role === 'proveedor' && DEMO_SELLER ? { address: DEMO_SELLER, label: t('qr.walletDemo') }
    : null

  if (!MINT) return <Notice tone="warn" text={t('qr.sinMint')} />
  if (!source) {
    return (
      <div>
        <p className="text-sm text-[var(--color-texto-2)]">{t('qr.sinWallet')}</p>
        {bridge && <button type="button" className="btn btn-primario mt-5 w-full" onClick={bridge.login}><KeyRound size={16} aria-hidden />{t('qr.entrarGoogle')}</button>}
      </div>
    )
  }

  const amt = normalizeAmount(amount)
  const url = buildPayUrl({ recipient: source.address, amount: amt ?? undefined, mint: MINT, label: 'Savia', message: memo.trim() || undefined })
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* sin permiso de portapapeles */ } }

  return (
    <div>
      <p className="text-sm text-[var(--color-texto-2)]">{t('qr.cobrarP')}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="qr-monto">{t('qr.monto')}</label>
          <div className="field"><span aria-hidden>$</span><input id="qr-monto" inputMode="decimal" className="tabular" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" aria-describedby="qr-monto-ayuda" /></div>
        </div>
        <div>
          <label className="field-label" htmlFor="qr-concepto">{t('qr.concepto')}</label>
          <div className="field"><input id="qr-concepto" maxLength={60} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder={t('qr.conceptoPh')} /></div>
        </div>
      </div>
      <p id="qr-monto-ayuda" className="mt-1.5 text-xs text-[var(--color-texto-2)]">{amount && !amt ? '—' : t('qr.montoLibre')}</p>

      <figure className="qr-card mt-4">
        <QrSvg text={url} label={t('qr.cobrarT')} />
        <figcaption className="mt-3 text-center">
          <p className="font-display text-2xl font-bold tabular">{amt ? `${amt} USDC` : 'USDC'}</p>
          <p className="text-xs text-[var(--color-texto-2)]">{t('qr.red')}{memo.trim() ? ` · ${memo.trim()}` : ''}</p>
          <p className="mt-1 text-xs"><span className="text-[var(--color-texto-2)]">{t('qr.para')}:</span> <span className="font-mono">{shortAddress(source.address)}</span> · {source.label}</p>
        </figcaption>
      </figure>

      <button type="button" className="btn btn-sereno mt-4 w-full" onClick={() => void copy()}>
        {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied ? t('qr.copiado') : t('qr.copiar')}
      </button>
      <p className="mt-3 text-center text-xs text-[var(--color-texto-2)]">{t('qr.escanealo')}</p>
    </div>
  )
}

/** QR en SVG nítido (sin dependencias de red ni canvas). */
function QrSvg({ text, label }: { text: string; label: string }) {
  const { size, d } = useMemo(() => {
    const qr = encode(text, { ecc: 'M', border: 2 })
    let path = ''
    qr.data.forEach((row, y) => row.forEach((on, x) => { if (on) path += `M${x} ${y}h1v1h-1z` }))
    return { size: qr.size, d: path }
  }, [text])
  return (
    <svg className="qr-svg" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fffdf8" />
      <path d={d} fill="#2a211a" />
    </svg>
  )
}

/* ─────────── Pagar ─────────── */

type Paso = { k: 'escanear' } | { k: 'confirmar'; req: PayRequest } | { k: 'enviando'; req: PayRequest; amount: string } | { k: 'listo'; hash: string; pending: boolean; amount: string } | { k: 'error'; message: string }

function Pagar({ bridge }: { bridge: PollarBridge | null }) {
  const { t } = useTranslation()
  const [paso, setPaso] = useState<Paso>({ k: 'escanear' })
  const [manual, setManual] = useState('')
  const [bad, setBad] = useState<string | null>(null)
  const [amount, setAmount] = useState('')

  const accept = useCallback((text: string) => {
    const req = parsePayUrl(text)
    if (!req) { setBad(t('qr.noQr')); return }
    if (req.mint && MINT && req.mint !== MINT) { setBad(t('qr.otroToken')); return }
    setBad(null)
    setAmount(req.amount ?? '')
    setPaso({ k: 'confirmar', req })
  }, [t])

  if (!bridge) return <Notice tone="info" text={t('qr.sinPollar')} />
  if (!MINT) return <Notice tone="warn" text={t('qr.sinMint')} />
  if (!bridge.ready) {
    return (
      <div>
        <p className="text-sm text-[var(--color-texto-2)]">{t('qr.facil')}</p>
        <button type="button" className="btn btn-primario mt-5 w-full" onClick={bridge.login}><KeyRound size={16} aria-hidden />{t('qr.entrarGoogle')}</button>
      </div>
    )
  }

  if (paso.k === 'escanear') {
    return (
      <div>
        <p className="text-sm text-[var(--color-texto-2)]">{t('qr.pagarP')}</p>
        <Scanner onResult={accept} />
        {bad && <Notice tone="warn" text={bad} />}
        <div className="mt-3 flex flex-wrap gap-2">
          <PhotoButton onResult={accept} onFail={() => setBad(t('qr.noQr'))} />
        </div>
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); accept(manual) }}>
          <label className="field-label" htmlFor="qr-manual">{t('qr.pegar')}</label>
          <div className="flex gap-2">
            <div className="field flex-1"><input id="qr-manual" value={manual} onChange={(e) => setManual(e.target.value)} placeholder={t('qr.pegarPh')} autoComplete="off" spellCheck={false} /></div>
            <button type="submit" className="btn btn-sereno" disabled={!manual.trim()}>{t('qr.usar')}</button>
          </div>
        </form>
      </div>
    )
  }

  if (paso.k === 'confirmar' || paso.k === 'enviando') {
    const req = paso.req
    const amt = normalizeAmount(amount)
    const sending = paso.k === 'enviando'
    const pay = async () => {
      if (!amt) return
      setPaso({ k: 'enviando', req, amount: amt })
      try {
        const r = await bridge.pay(req.recipient, toBaseUnits(amt), MINT)
        setPaso({ k: 'listo', hash: r.hash, pending: r.pending, amount: amt })
      } catch (e) {
        setPaso({ k: 'error', message: e instanceof Error ? e.message : String(e) })
      }
    }
    return (
      <div>
        <p className="eyebrow text-[var(--color-acento-texto)]">{t('qr.confirmarT')}</p>
        <dl className="receipt mt-3">
          <div><dt>{t('qr.para')}</dt><dd className="font-mono">{shortAddress(req.recipient)}{req.label ? ` · ${req.label}` : ''}</dd></div>
          {req.message && <div><dt>{t('qr.concepto')}</dt><dd>{req.message}</dd></div>}
          <div><dt>{t('modal.red')}</dt><dd>{t('qr.red')}</dd></div>
          {req.amount && <div className="is-total"><dt>{t('modal.total')}</dt><dd className="tabular">{req.amount} USDC</dd></div>}
        </dl>
        {!req.amount && (
          <div className="mt-4">
            <label className="field-label" htmlFor="qr-pagar-monto">{t('qr.monto')}</label>
            <div className="field"><span aria-hidden>$</span><input id="qr-pagar-monto" inputMode="decimal" className="tabular" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></div>
          </div>
        )}
        <p className="mt-3 text-xs text-[var(--color-texto-2)]">{t('qr.walletGoogle')}: <span className="font-mono">{bridge.address ? shortAddress(bridge.address) : '—'}</span></p>
        <button type="button" className="btn btn-tinta mt-5 w-full" disabled={!amt || sending} onClick={() => void pay()}>
          {sending ? <><Loader2 size={16} className="animate-spin" aria-hidden />{t('qr.pagando')}</> : t('qr.pagarBtn', { monto: amt ?? '0' })}
        </button>
        {!sending && <button type="button" className="btn mt-2 w-full border border-[var(--color-borde)]" onClick={() => setPaso({ k: 'escanear' })}>{t('comun.volver')}</button>}
      </div>
    )
  }

  if (paso.k === 'listo') {
    return (
      <div className="text-center" aria-live="polite">
        <span className="qr-ok" aria-hidden><Check size={28} /></span>
        <p className="mt-3 font-display text-2xl font-bold">{t('qr.listoT')}</p>
        <p className="mt-1 font-display text-xl tabular">{paso.amount} USDC</p>
        <p className="mt-2 text-sm text-[var(--color-texto-2)]">{paso.pending ? t('qr.pendiente') : t('qr.listoP')}</p>
        <a className="btn btn-sereno mt-5 w-full" href={explorerTx(paso.hash)} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden />{t('qr.verTx')}</a>
        <button type="button" className="btn mt-2 w-full border border-[var(--color-borde)]" onClick={() => setPaso({ k: 'escanear' })}><ScanLine size={16} aria-hidden />{t('qr.reintentar')}</button>
      </div>
    )
  }

  return (
    <div aria-live="assertive">
      <Notice tone="warn" text={`${t('qr.errorT')}. ${t('qr.errorP')}`} />
      <p className="mt-2 break-words text-xs text-[var(--color-texto-2)]">{paso.message}</p>
      <button type="button" className="btn btn-sereno mt-4 w-full" onClick={() => setPaso({ k: 'escanear' })}><ScanLine size={16} aria-hidden />{t('qr.reintentar')}</button>
    </div>
  )
}

/* ─────────── Lectura de QR ─────────── */

interface Detector { detect: (src: CanvasImageSource) => Promise<{ rawValue?: string }[]> }
type DetectorCtor = new (o: { formats: string[] }) => Detector

function nativeDetector(): Detector | null {
  const D = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
  try { return D ? new D({ formats: ['qr_code'] }) : null } catch { return null }
}

/** Lee un QR de una imagen o un fotograma: BarcodeDetector si existe; si no, jsQR (cargado en diferido). */
async function decodeFrame(src: CanvasImageSource, w: number, h: number, detector: Detector | null, canvas: HTMLCanvasElement): Promise<string | null> {
  if (detector) { const codes = await detector.detect(src); return codes[0]?.rawValue ?? null }
  const { default: jsQR } = await import('jsqr')
  const scale = Math.min(1, 900 / Math.max(w, h))
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })?.data ?? null
}

function Scanner({ onResult }: { onResult: (text: string) => void }) {
  const { t } = useTranslation()
  const video = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    const detector = nativeDetector()
    const canvas = document.createElement('canvas')
    const tick = async () => {
      if (stopped) return
      const v = video.current
      if (v && v.readyState >= 2 && v.videoWidth) {
        try {
          const text = await decodeFrame(v, v.videoWidth, v.videoHeight, detector, canvas)
          if (text && !stopped && parsePayUrl(text)) { onResult(text); return }
        } catch { /* fotograma ilegible: se sigue intentando */ }
      }
      timer = window.setTimeout(() => void tick(), 300)
    }
    if (!navigator.mediaDevices?.getUserMedia) { setFailed(true); return }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (stopped) { s.getTracks().forEach((tr) => tr.stop()); return }
        stream = s
        if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => undefined) }
        void tick()
      })
      .catch(() => setFailed(true))
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((tr) => tr.stop()) }
  }, [onResult])

  if (failed) return <Notice tone="info" text={t('qr.camaraError')} />
  return (
    <div className="qr-scan mt-4">
      <video ref={video} muted playsInline aria-label={t('qr.camara')} />
      <span className="qr-scan-frame" aria-hidden />
      <p className="qr-scan-hint"><Camera size={14} aria-hidden /> {t('qr.camara')}</p>
    </div>
  )
}

function PhotoButton({ onResult, onFail }: { onResult: (text: string) => void; onFail: () => void }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const read = async (file: File) => {
    try {
      const bmp = await createImageBitmap(file)
      const text = await decodeFrame(bmp, bmp.width, bmp.height, nativeDetector(), document.createElement('canvas'))
      if (text) onResult(text); else onFail()
    } catch { onFail() }
  }
  return (
    <>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = '' }} />
      <button type="button" className="chip-btn" onClick={() => input.current?.click()}><ImageUp size={14} aria-hidden /> {t('qr.subirFoto')}</button>
    </>
  )
}

function Notice({ tone, text }: { tone: 'info' | 'warn'; text: string }) {
  return (
    <p className={`qr-notice mt-3 ${tone === 'warn' ? 'is-warn' : ''}`} role={tone === 'warn' ? 'alert' : 'status'}>
      {tone === 'warn' ? <TriangleAlert size={16} aria-hidden /> : <QrCode size={16} aria-hidden />}<span>{text}</span>
    </p>
  )
}
