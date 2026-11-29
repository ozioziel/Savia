import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { apply, DomainError, seedWorld, SELLER_DEMO, viewFor, type Action, type Actor, type Business, type Offer, type Role, type World } from '@savia/domain'
import { apiEnabled, fetchState, postAction, resetDemo, type Me } from './api'
import { signOutAuth } from './supabase'
import { sendOrderInstruction, sendSolana, solanaEnabled, walletAddress } from './solana'

/*
  Estado de la web. Guarda el mundo y expone solo la vista del rol activo (viewFor), igual que la
  API. Dos modos:
   - Demo local (sin VITE_API_URL): las reglas de @savia/domain se aplican en el navegador.
   - API: el servidor es la autoridad; la web envía acciones, recibe su vista y consulta cada pocos
     segundos para que emprendedor y proveedor vean el mismo flujo en navegadores distintos.
  Los pasos de dinero pasan por las fases reales: firma → pendiente → confirmada (o fallida).
*/

export { deriveItems, nextGoal, savedPct, stageFor } from '@savia/domain'

export type TxStatus = 'firmando' | 'pendiente' | 'confirmada' | 'fallida'
export interface PendingTx { id: string; kind: 'deposito' | 'retiro' | 'escrow' | 'liberar' | 'cancelar'; businessId: string; amountMinor: number; status: TxStatus; error?: string; signature?: string; onchain?: boolean }

type View = Pick<World, 'businesses' | 'orders' | 'offers' | 'conversations' | 'notices' | 'opportunities'>

interface DemoState extends View {
  world: World
  tx: PendingTx | null
  role: Role | null
  wallet: string | null
  celebrated: string[]
  arrived: { businessId: string; itemId: string } | null
  /** Último error de una acción, para mostrarlo con su siguiente paso. */
  error: string | null
  /** Perfil de una cuenta real (Supabase). null = cuentas de demostración. */
  me: Me | null
  setMe: (me: Me | null) => void
  clearError: () => void
  clearArrived: () => void
  signIn: (role: Role) => void
  switchRole: () => void
  signOut: () => void
  connectWallet: () => Promise<void>
  /** Wallet de Solana creada con Pollar (Google): para recibir; el escrow firma con Phantom/Solflare. */
  setPollarWallet: (address: string) => void
  sync: () => Promise<void>
  /** Ya llegó (o falló) la primera respuesta de la API en esta sesión. No se guarda. */
  synced: boolean
  deposit: (businessId: string, minor: number) => Promise<void>
  withdraw: (businessId: string, minor: number) => Promise<void>
  fundEscrow: (businessId: string, itemId: string, amountMinor: number, seller: string) => Promise<void>
  confirmReceipt: (orderId: string) => Promise<void>
  cancelOrder: (orderId: string) => Promise<void>
  markShipped: (orderId: string, shipRef?: string) => Promise<void>
  answerOffer: (conversationId: string, messageId: string, accept: boolean) => Promise<void>
  counterOffer: (conversationId: string, priceMinor: number) => Promise<void>
  sendMessage: (conversationId: string, text: string) => Promise<void>
  shareNeed: (businessId: string, itemId: string) => Promise<void>
  sendOffer: (opportunityId: string, priceMinor: number, shippingMinor: number, days: number) => Promise<void>
  addProduct: (p: { title: string; priceMinor: number; location: string; stock: string; itemHint?: string }) => Promise<void>
  registerPurchase: (businessId: string, itemId: string, amountMinor: number) => Promise<void>
  chooseOffer: (businessId: string, itemId: string, offerId: string) => Promise<void>
  addBusiness: (b: Business, offers?: Offer[]) => Promise<void>
  markCelebrated: (itemId: string) => void
  readNotices: () => void
  readConversation: (id: string) => void
  reset: () => Promise<void>
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const uid = () => Math.random().toString(36).slice(2, 9)
const actorFor = (role: Role | null): Actor => (role === 'proveedor' ? { role, userId: 'demo-proveedor', supplierName: SELLER_DEMO } : { role: 'emprendedor', userId: 'demo-emprendedor' })
const project = (world: World, role: Role | null): View => viewFor(world, actorFor(role))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo completar la acción')

const initialWorld = seedWorld()

export const useDemo = create<DemoState>()(
  persist(
    (set, get) => {
      /** Aplica una acción: en la API (autoridad) o localmente con las mismas reglas. */
      const run = async (action: Action) => {
        const { role } = get()
        if (apiEnabled() && role) {
          const view = await postAction(role, action)
          set({ ...view })
          return
        }
        const world = apply(get().world, action, actorFor(role), { now: new Date().toISOString(), id: uid })
        set({ world, ...project(world, role) })
      }

      /** Pasos de dinero: firma en la wallet (si Solana está configurado), luego la acción. */
      const money = async (kind: PendingTx['kind'], businessId: string, amountMinor: number, action: Action) => {
        const id = uid()
        const onchain = solanaEnabled()
        const phase = (status: TxStatus, error?: string, signature?: string) => set({ tx: { id, kind, businessId, amountMinor, status, error, signature, onchain } })
        try {
          phase('firmando')
          let signature: string | undefined
          if (onchain) {
            const sent = () => phase('pendiente')
            if (action.type === 'confirmReceipt' || action.type === 'cancelOrder') {
              const o = get().orders.find((x) => x.id === action.orderId)!
              signature = await sendOrderInstruction(action.type === 'confirmReceipt' ? 'release' : 'cancel', o.businessId, o.id, null, sent)
            } else signature = await sendSolana(action, sent)
          }
          else { await wait(800); phase('pendiente'); await wait(1100) }
          // Solo tras la confirmación cambia el saldo: una firma rechazada no suma nada.
          await run(signature ? ({ ...action, signature } as Action) : action)
          phase('confirmada', undefined, signature)
          await wait(signature ? 5000 : 2200)
          if (get().tx?.id === id) set({ tx: null })
        } catch (e) {
          phase('fallida', msgOf(e))
          set({ error: msgOf(e) })
          await wait(4000)
          if (get().tx?.id === id) set({ tx: null })
          throw e
        }
      }

      const safe = async (action: Action) => {
        try { await run(action) } catch (e) { set({ error: e instanceof DomainError || e instanceof Error ? e.message : msgOf(e) }) }
      }

      return {
        world: initialWorld,
        ...project(initialWorld, null),
        tx: null,
        role: null,
        wallet: null,
        celebrated: ['i-utensilios'],
        arrived: null,
        error: null,
        me: null,
        setMe: (me) => set({ me }),
        clearError: () => set({ error: null }),
        clearArrived: () => set({ arrived: null }),
        signIn: (role) => { set({ role, ...project(get().world, role) }); void get().sync() },
        switchRole: () => { const role: Role = get().role === 'proveedor' ? 'emprendedor' : 'proveedor'; set({ role, ...project(get().world, role) }); void get().sync() },
        signOut: () => { set({ role: null, me: null }); void signOutAuth() },
        connectWallet: async () => { const a = solanaEnabled() ? await walletAddress(true) : null; set({ wallet: a ? `${a.slice(0, 4)}…${a.slice(-4)}` : 'demo' }) },
        setPollarWallet: (a) => { if (!get().wallet || get().wallet === 'demo') set({ wallet: `${a.slice(0, 4)}…${a.slice(-4)}` }) },
        synced: false,
        sync: async () => {
          const { role } = get()
          if (!apiEnabled() || !role) return
          try { set({ ...(await fetchState(role)), synced: true }) } catch { set({ synced: true }) /* sin red: se mantiene la última vista */ }
        },

        deposit: (businessId, minor) => money('deposito', businessId, minor, { type: 'deposit', businessId, amountMinor: minor }).catch(() => undefined),
        withdraw: (businessId, minor) => money('retiro', businessId, minor, { type: 'withdraw', businessId, amountMinor: minor }).catch(() => undefined),
        // El id del pedido se fija antes de firmar: es la semilla de su cuenta on-chain.
        fundEscrow: async (businessId, itemId, amountMinor, seller) => money('escrow', businessId, amountMinor, { type: 'fundEscrow', businessId, itemId, amountMinor, seller, orderId: `o-${uid()}`, buyerWallet: (await walletAddress()) ?? undefined }).catch(() => undefined),
        confirmReceipt: async (orderId) => {
          const o = get().orders.find((x) => x.id === orderId)
          if (!o) return
          try {
            await money('liberar', o.businessId, o.amountMinor, { type: 'confirmReceipt', orderId })
            set({ arrived: { businessId: o.businessId, itemId: o.itemId } })
          } catch { /* el aviso de error ya se mostró */ }
        },
        cancelOrder: async (orderId) => {
          const o = get().orders.find((x) => x.id === orderId)
          if (o) await money('cancelar', o.businessId, o.amountMinor, { type: 'cancelOrder', orderId }).catch(() => undefined)
        },
        markShipped: async (orderId, shipRef) => {
          const o = get().orders.find((x) => x.id === orderId)
          if (!o) return
          try {
            // Con Solana, el vendedor firma el cambio de estado del pedido en su wallet.
            const signature = solanaEnabled() && o.buyerWallet ? await sendOrderInstruction('mark_shipped', o.businessId, o.id, o.buyerWallet, () => undefined) : undefined
            await run({ type: 'markShipped', orderId, shipRef, signature })
          } catch (e) { set({ error: msgOf(e) }) }
        },
        answerOffer: (conversationId, messageId, accept) => safe({ type: 'answerOffer', conversationId, messageId, accept }),
        counterOffer: (conversationId, priceMinor) => safe({ type: 'counterOffer', conversationId, priceMinor }),
        sendMessage: (conversationId, text) => safe({ type: 'sendMessage', conversationId, text }),
        shareNeed: (businessId, itemId) => safe({ type: 'shareNeed', businessId, itemId }),
        sendOffer: (opportunityId, priceMinor, shippingMinor, days) => safe({ type: 'sendOffer', opportunityId, priceMinor, shippingMinor, days }),
        addProduct: (p) => safe({ type: 'addProduct', ...p }),
        registerPurchase: (businessId, itemId, amountMinor) => safe({ type: 'registerPurchase', businessId, itemId, amountMinor }),
        chooseOffer: (businessId, itemId, offerId) => safe({ type: 'chooseOffer', businessId, itemId, offerId }),
        addBusiness: (business, offers) => safe({ type: 'createBusiness', business, offers }),
        markCelebrated: (itemId) => set((s) => (s.celebrated.includes(itemId) ? s : { celebrated: [...s.celebrated, itemId] })),
        readNotices: () => void safe({ type: 'readNotices' }),
        readConversation: (conversationId) => void safe({ type: 'readConversation', conversationId }),
        reset: async () => {
          const { role } = get()
          if (apiEnabled() && role) { set({ ...(await resetDemo(role)) }); return }
          const world = seedWorld()
          set({ world, ...project(world, role), celebrated: ['i-utensilios'], arrived: null })
        },
      }
    },
    {
      name: 'savia-demo-v3',
      partialize: (s) => ({ world: s.world, role: s.role, wallet: s.wallet, celebrated: s.celebrated, me: s.me }),
      merge: (persisted, current) => {
        const p = persisted as Partial<DemoState>
        const world = p.world ?? current.world
        // Versiones previas guardaban una dirección ficticia: ahora se marca como wallet de demostración.
        const wallet = p.wallet?.endsWith('demo') ? 'demo' : (p.wallet ?? null)
        return { ...current, ...p, wallet, world, ...project(world, p.role ?? null) }
      },
    },
  ),
)

export const useBusiness = (id?: string) => useDemo((s) => s.businesses.find((b) => b.id === id))
