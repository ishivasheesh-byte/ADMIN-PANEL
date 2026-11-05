import { useState, useEffect, useRef } from 'react'
import { Outlet } from 'react-router-dom'
import { useSidebar } from '../contexts/SidebarContext'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import GlobalSosBanner from './GlobalSosBanner'
import ScrollToTop from './ScrollToTop'
import ToastContainer from './ToastContainer'
import ToastBridge from './ToastBridge'
import { PagePermissionGate } from './ProtectedRoute'
import { useAuth } from '../contexts/AuthContext'

export default function Layout() {
  const { hasPermission } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { isCollapsed } = useSidebar()
  const mainRef = useRef(null)

  useEffect(() => {
    if (!sidebarOpen) return
    const onKey = (e) => { if (e.key === 'Escape') setSidebarOpen(false) }
    document.addEventListener('keydown', onKey)
    const main = mainRef.current
    const prev = main ? main.style.overflow : ''
    if (main) main.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      if (main) main.style.overflow = prev
    }
  }, [sidebarOpen])

  return (
    <div className="h-dvh-safe flex flex-col overflow-hidden bg-background">
      <ScrollToTop scrollRef={mainRef} />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      {hasPermission('sos.manage') && <GlobalSosBanner />}
      <TopBar onMenuClick={() => setSidebarOpen(true)} />
      <ToastContainer />
      <ToastBridge />
      <div
        ref={mainRef}
        className={`app-main flex-1 min-h-0 overflow-y-auto transition-all duration-300 ease-in-out ${
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <PagePermissionGate>
          <Outlet />
        </PagePermissionGate>
      </div>
    </div>
  )
}
