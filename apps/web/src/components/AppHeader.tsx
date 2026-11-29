import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeftRight, Bell, ChevronDown, Languages, LogOut, QrCode, RotateCcw, ScanLine, Wallet } from 'lucide-react'
import { Logo, DemoTag } from './ui'
import { useDemo } from '../data/store'
import { SELLER_DEMO } from '../data/mock'

const POLLAR_KEY = import.meta.env.VITE_POLLAR_API_KEY as string | undefined
const PollarShell = lazy(() => import('./PollarWallet'))
// Sin Pollar, el diálogo de QR se monta solo (cobra con la wallet de navegador o la del proveedor demo).
const QrPayments = lazy(() => import('./QrPayments'))
import { useQr } from '../data/qr'
const initials = (n: string) => n.split(/s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'S'
import { useL } from '../i18n'
import { time } from '../lib/format'

function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return { open, setOpen, ref }
}

function BellMenu() {
  const { t } = useTranslation()
  const L = useL()
  const notices = useDemo((s) => s.notices)
  const readNotices = useDemo((s) => s.readNotices)
  const nav = useNavigate()
  const { open, setOpen, ref } = usePopover()
  const unread = notices.filter((n) => !n.read).length
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="icon-btn relative" aria-label={`${t('nav.notificaciones')}${unread ? ` (${unread})` : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Bell size={19} aria-hidden />
        {unread > 0 && <span className="bell-badge tabular" aria-hidden>{unread}</span>}
      </button>
      {open && (
        <div className="popover w-[min(360px,calc(100vw-24px))]" role="menu">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <strong className="text-sm">{t('nav.notificaciones')}</strong>
            {unread > 0 && <button type="button" className="text-xs underline-offset-2 hover:underline" onClick={readNotices}>{t('nav.marcarLeidas')}</button>}
          </div>
          {notices.length === 0 && <p className="px-4 pb-4 text-sm opacity-80">{t('nav.sinNotificaciones')}</p>}
          <ul className="max-h-80 overflow-auto pb-2">
            {notices.map((n) => (
              <li key={n.id}>
                <button type="button" role="menuitem" className={`notice ${n.read ? '' : 'is-unread'}`} onClick={() => { setOpen(false); readNotices(); nav(n.href) }}>
                  <span className="notice-dot" aria-hidden />
                  <span className="min-w-0 text-left">
                    <span className="block text-sm leading-snug">{L(n.text)}</span>
                    <span className="block text-xs opacity-70">{time(n.at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function AccountMenu() {
  const { t, i18n } = useTranslation()
  const { wallet, connectWallet, reset, signOut, role, switchRole, me, setPollarWallet } = useDemo()
  const nav = useNavigate()
  const { open, setOpen, ref } = usePopover()
  const en = i18n.language?.startsWith('en')
  const supplier = role === 'proveedor'
  const name = me ? (me.supplierName ?? me.displayName ?? t('nav.cuenta')) : supplier ? SELLER_DEMO : t('nav.perfilEmp')
  // Pollar se carga al abrir el menú (o un diálogo de QR) la primera vez y queda montado.
  const qrMode = useQr((s) => s.mode)
  const [pollarOn, setPollarOn] = useState(false)
  useEffect(() => { if ((open || qrMode) && POLLAR_KEY) setPollarOn(true) }, [open, qrMode])
  const menu = (pollarSlot: ReactNode) => (
    <div className="relative" ref={ref}>
      <button type="button" className="account-btn" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}>
        <span className="avatar" aria-hidden>{initials(name)}</span>
        <span className="hidden text-sm sm:inline">{t('nav.cuenta')}</span>
        <ChevronDown size={15} aria-hidden />
      </button>
      {open && (
        <div className="popover right-0 w-72" role="menu">
          <div className="px-4 pt-3 pb-3 border-b border-[var(--color-borde)]">
            <p className="font-semibold">{name}</p>
            <p className="menu-hint text-xs">{supplier ? t('nav.rolProv') : t('nav.rolEmp')}{me ? '' : ` · ${t('comun.demo')}`}</p>
          </div>
          <div className="px-4 pt-3 pb-3 border-b border-[var(--color-borde)]">
            <p className="menu-hint text-xs uppercase tracking-[0.12em]">{t('nav.wallet')}</p>
            {wallet ? (
              wallet === 'demo'
              ? <p className="mt-1 text-sm">{t('nav.walletDemo')} <span className="demo-tag ml-1">{t('tx.simulada')}</span></p>
              : <p className="mt-1 font-mono text-sm">{wallet} <span className="demo-tag ml-1">{t('comun.devnet')}</span></p>
            ) : (
              <button type="button" className="btn btn-primario mt-2 w-full" onClick={() => void connectWallet()}><Wallet size={16} aria-hidden />{t('nav.conectarWallet')}</button>
            )}
            {pollarSlot}
          </div>
          {!me && <button type="button" role="menuitem" className="menu-item" onClick={() => { setOpen(false); switchRole() }}>
            <ArrowLeftRight size={16} aria-hidden /> {supplier ? t('nav.verComoEmp') : t('nav.verComoProv')}
          </button>}
          <button type="button" role="menuitem" className="menu-item" onClick={() => i18n.changeLanguage(en ? 'es' : 'en')}>
            <Languages size={16} aria-hidden /> {t('comun.idioma')}: {en ? 'English' : 'Español'}
          </button>
          {!me && <button type="button" role="menuitem" className="menu-item" onClick={() => { void reset(); setOpen(false) }}>
            <RotateCcw size={16} aria-hidden /> {t('nav.reiniciarDemo')}
          </button>}
          <button type="button" role="menuitem" className="menu-item" onClick={() => { signOut(); nav('/') }}>
            <LogOut size={16} aria-hidden /> {t('nav.salir')}
          </button>
        </div>
      )}
    </div>
  )
  if (POLLAR_KEY && pollarOn) return <Suspense fallback={menu(null)}><PollarShell apiKey={POLLAR_KEY} onAddress={setPollarWallet} render={menu} /></Suspense>
  return <>{menu(null)}{!POLLAR_KEY && qrMode && <Suspense fallback={null}><QrPayments bridge={null} /></Suspense>}</>
}

/** Botón para abrir el diálogo de QR desde cualquier pantalla. */
export function QrButton({ mode, className = 'btn btn-sereno' }: { mode: 'cobrar' | 'pagar'; className?: string }) {
  const { t } = useTranslation()
  const Icon = mode === 'cobrar' ? QrCode : ScanLine
  return <button type="button" className={className} onClick={() => useQr.getState().open(mode)}><Icon size={16} aria-hidden />{t(mode === 'cobrar' ? 'qr.cobrar' : 'qr.pagar')}</button>
}

export default function AppHeader({ supplier = false }: { supplier?: boolean }) {
  const { t } = useTranslation()
  const unreadChats = useDemo((s) => s.conversations.reduce((a, c) => a + c.unread, 0))
  const openOpps = useDemo((s) => s.opportunities.filter((o) => !o.offered).length)
  const toShip = useDemo((s) => s.orders.filter((o) => o.state === 'financiada').length)
  const links: { to: string; label: string; end?: boolean; badge?: number }[] = supplier
    ? [
        { to: '/proveedor', label: t('nav.prov.inicio'), end: true },
        { to: '/proveedor/productos', label: t('nav.prov.productos') },
        { to: '/proveedor/oportunidades', label: t('nav.prov.oportunidades'), badge: openOpps },
        { to: '/proveedor/pedidos', label: t('nav.prov.pedidos'), badge: toShip },
        { to: '/proveedor/mensajes', label: t('nav.prov.mensajes'), badge: unreadChats },
      ]
    : [
        { to: '/app/negocios', label: t('nav.negocios') },
        { to: '/app/marketplace', label: t('nav.marketplace') },
        { to: '/app/mensajes', label: t('nav.mensajes'), badge: unreadChats },
      ]
  return (
    <header className="app-header">
      <a href="#contenido" className="skip-link">{t('comun.saltar')}</a>
      <div className="app-header-inner">
        <Link to={supplier ? '/proveedor' : '/app/negocios'} aria-label="Savia" className="shrink-0"><Logo /></Link>
        <nav aria-label="principal" className="main-nav">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
              {l.label}
              {!!l.badge && <span className="nav-badge tabular" aria-label={`(${l.badge})`}>{l.badge}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="hidden xl:inline-flex"><DemoTag long /></span>
          <BellMenu />
          <AccountMenu />
        </div>
      </div>
    </header>
  )
}
