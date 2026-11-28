import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Mail, Sprout, Store } from 'lucide-react'
import { Logo, DemoTag } from '../components/ui'
import { Seedling } from '../components/illustrations'
import { useDemo } from '../data/store'
import { createProfile, fetchMe, type Me } from '../data/api'
import { authEnabled, initAuth, sendMagicLink } from '../data/supabase'
import type { Role } from '../data/types'

/*
  Entrada: cuenta real con Supabase (enlace por correo, sin contraseña) cuando está configurado, y
  las dos cuentas de demostración, siempre marcadas como tales. Una cuenta real nueva elige su rol
  una sola vez; el servidor lo guarda en su perfil (el cliente nunca decide el rol por su cuenta).
*/
export default function Entrar() {
  const { t } = useTranslation()
  const signIn = useDemo((s) => s.signIn)
  const setMe = useDemo((s) => s.setMe)
  const connectWallet = useDemo((s) => s.connectWallet)
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Me | null>(null)
  const [role, setRole] = useState<Role>('emprendedor')
  const [name, setName] = useState('')
  const [shop, setShop] = useState('')

  const home = (r: Role) => nav(r === 'emprendedor' ? '/app/negocios' : '/proveedor')
  const go = (r: Role) => {
    setMe(null)
    signIn(r)
    void connectWallet()
    home(r)
  }

  // Al volver del enlace del correo, Supabase restaura la sesión y la API dice si falta el perfil.
  useEffect(() => {
    if (!authEnabled()) return
    void initAuth(async (s) => {
      if (!s) return
      try {
        const me = await fetchMe(null)
        if (me.needsProfile || !me.role) { setPending(me); return }
        setMe(me)
        signIn(me.role)
        home(me.role)
      } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try { await sendMagicLink(email.trim()); setSent(true) } catch (x) { setError(x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
  }
  const submitProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const me = await createProfile({ role, displayName: name.trim() || undefined, supplierName: role === 'proveedor' ? shop.trim() : undefined })
      setMe(me)
      signIn(role)
      home(role)
    } catch (x) { setError(x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
  }

  return (
    <div className="entrar">
      <aside className="band entrar-side">
        <Link to="/" aria-label="Savia" className="self-start"><Logo /></Link>
        <Seedling stage={5} className="mx-auto w-[min(260px,60%)]" />
        <p className="font-display text-[clamp(1.4rem,2.4vw,2rem)] leading-snug">{t('landing.pie').split('·')[1]?.trim()}</p>
      </aside>
      <main id="contenido" className="entrar-main">
        {pending ? (
          <form className="max-w-xl" onSubmit={submitProfile}>
            <h1 className="text-3xl font-bold md:text-[2.4rem]">{t('entrar.perfilT')}</h1>
            <p className="mt-2 text-[var(--color-texto-2)]">{t('entrar.perfilP')}</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('entrar.perfilT')}>
              {(['emprendedor', 'proveedor'] as const).map((r) => (
                <button key={r} type="button" role="radio" aria-checked={role === r} className={`role-card ${role === r ? 'is-on' : ''}`} onClick={() => setRole(r)}>
                  {r === 'emprendedor' ? <Sprout size={24} aria-hidden className="text-[var(--color-acento-texto)]" /> : <Store size={24} aria-hidden className="text-[var(--color-acento-texto)]" />}
                  <strong className="mt-3 block font-display text-lg">{t(`entrar.${r}`)}</strong>
                </button>
              ))}
            </div>
            <label htmlFor="nombre" className="field-label mt-6">{t('entrar.tuNombre')}</label>
            <div className="field"><input id="nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" /></div>
            {role === 'proveedor' && (
              <>
                <label htmlFor="comercio" className="field-label mt-4">{t('entrar.nombreComercial')}</label>
                <div className="field"><input id="comercio" value={shop} onChange={(e) => setShop(e.target.value)} maxLength={80} required minLength={2} /></div>
              </>
            )}
            {error && <p className="mt-4 text-sm text-[var(--color-alerta)]" role="alert">{error}</p>}
            <button type="submit" className="btn btn-tinta mt-6 w-full" disabled={busy || (role === 'proveedor' && shop.trim().length < 2)}>{t('comun.continuar')}</button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold md:text-[2.6rem]">{t('entrar.titulo')}</h1>
            </div>
            {authEnabled() && (
              <section className="mt-6 max-w-xl" aria-labelledby="correo-t">
                <h2 id="correo-t" className="font-display text-xl font-bold">{t('entrar.correoT')}</h2>
                <p className="mt-1 text-sm text-[var(--color-texto-2)]">{t('entrar.correoP')}</p>
                {sent ? (
                  <p className="note mt-3 !mb-0" role="status"><Mail size={16} aria-hidden className="shrink-0" /> {t('entrar.enlaceEnviado', { email })}</p>
                ) : (
                  <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={submitEmail}>
                    <label htmlFor="correo" className="sr-only">{t('entrar.correo')}</label>
                    <div className="field flex-1"><Mail size={16} aria-hidden /><input id="correo" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="email" /></div>
                    <button type="submit" className="btn btn-tinta" disabled={busy || !email.includes('@')}>{t('entrar.enviarEnlace')}</button>
                  </form>
                )}
                {error && <p className="mt-2 text-sm text-[var(--color-alerta)]" role="alert">{error}</p>}
              </section>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <h2 className="font-display text-xl font-bold">{authEnabled() ? t('entrar.oDemo') : t('entrar.sub')}</h2>
              <DemoTag />
            </div>
            <div className="mt-4 grid max-w-2xl gap-4 md:grid-cols-2">
              <button type="button" className="role-card" onClick={() => go('emprendedor')}>
                <Sprout size={26} aria-hidden className="text-[var(--color-acento-texto)]" />
                <strong className="mt-4 block font-display text-xl">{t('entrar.emprendedor')}</strong>
                <span className="mt-1 block text-[var(--color-texto-2)]">{t('entrar.emprendedorP')}</span>
              </button>
              <button type="button" className="role-card" onClick={() => go('proveedor')}>
                <Store size={26} aria-hidden className="text-[var(--color-acento-texto)]" />
                <strong className="mt-4 block font-display text-xl">{t('entrar.proveedor')}</strong>
                <span className="mt-1 block text-[var(--color-texto-2)]">{t('entrar.proveedorP')}</span>
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
