import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import './i18n'
import './styles/index.css'
import './styles/app.css'
import './styles/identity.css'
import Landing from './pages/Landing'
import Entrar from './pages/Entrar'
import { AppLayout, BusinessesLayout, SupplierLayout } from './app/Layouts'
import { BusinessDetail, BusinessesWorld } from './pages/Businesses'
import CreateBusiness from './pages/CreateBusiness'
import Marketplace from './pages/Marketplace'
import Messages from './pages/Messages'
import { SupplierHome, SupplierOpportunities, SupplierOrders, SupplierProducts } from './pages/Supplier'
import { authEnabled, initAuth } from './data/supabase'
import { useDemo } from './data/store'

const Page = ({ children }: { children: ReactNode }) => <main id="contenido" className="page">{children}</main>

const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/entrar', element: <Entrar /> },
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/app/negocios" replace /> },
      {
        path: 'negocios',
        element: <BusinessesLayout />,
        children: [
          { index: true, element: <BusinessesWorld /> },
          { path: 'nuevo', element: <CreateBusiness /> },
          { path: ':id', element: <BusinessDetail /> },
        ],
      },
      { path: 'marketplace', element: <Marketplace /> },
      { path: 'mensajes', element: <Messages /> },
    ],
  },
  {
    path: '/proveedor',
    element: <SupplierLayout />,
    children: [
      { index: true, element: <Page><SupplierHome /></Page> },
      { path: 'productos', element: <Page><SupplierProducts /></Page> },
      { path: 'oportunidades', element: <Page><SupplierOpportunities /></Page> },
      { path: 'pedidos', element: <Page><SupplierOrders /></Page> },
      { path: 'mensajes', element: <Messages supplier /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

// Con cuentas reales, la sesión se restaura antes de pintar: ninguna petición sale sin su token.
// Si la sesión venció, se cierra también en la app (nunca se cae en silencio a la cuenta demo).
const boot = authEnabled()
  ? initAuth((s) => { if (!s && useDemo.getState().me) useDemo.getState().signOut() }).catch(() => undefined)
  : Promise.resolve()

void boot.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
  // La pantalla de carga de index.html se desvanece cuando la app ya pintó su primer cuadro.
  const splash = document.getElementById('splash')
  requestAnimationFrame(() => requestAnimationFrame(() => {
    splash?.classList.add('is-done')
    setTimeout(() => splash?.remove(), 700)
  }))
})
