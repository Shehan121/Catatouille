import { useState } from 'react'
import { Bell, CookingPot, LayoutDashboard, Refrigerator, Settings, Sparkles } from 'lucide-react'
import { DashboardPage } from './features/dashboard/DashboardPage'
import './App.css'

const navigation = [
  { label: 'Overview', href: '#overview', icon: LayoutDashboard },
  { label: 'My pantry', href: '#pantry', icon: Refrigerator },
  { label: 'Recipes', href: '#recipes', icon: CookingPot },
  { label: 'Kitchen setup', href: '#kitchen', icon: Settings },
]

function App() {
  const [notice, setNotice] = useState('')

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="Catatoile home">
          <span className="brand-mark" aria-hidden="true">
            <CookingPot size={20} strokeWidth={2.2} />
          </span>
          <span>catatoile</span>
        </a>

        <p className="sidebar-label">YOUR KITCHEN</p>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map(({ label, href, icon: Icon }, index) => (
            <a
              className={`nav-link${index === 0 ? ' is-active' : ''}`}
              href={href}
              key={label}
              aria-current={index === 0 ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
              <span>{label}</span>
              {label === 'My pantry' && <span className="nav-count">12</span>}
            </a>
          ))}
        </nav>

        <div className="sidebar-tip">
          <span className="tip-icon"><Sparkles size={16} aria-hidden="true" /></span>
          <p className="tip-title">A little less waste adds up.</p>
          <p className="tip-copy">Use what you have and make something lovely.</p>
        </div>

        <div className="profile">
          <span className="profile-avatar" aria-hidden="true">S</span>
          <span className="profile-copy">
            <strong>My kitchen</strong>
            <span>Home cook</span>
          </span>
          <Settings size={17} className="profile-settings" aria-hidden="true" />
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>Kitchen</span><span aria-hidden="true">/</span><strong>Overview</strong></div>
          <button className="icon-button notification-button" type="button" aria-label="Notifications">
            <Bell size={19} strokeWidth={1.8} aria-hidden="true" />
            <span className="notification-dot" aria-hidden="true" />
          </button>
        </header>

        <DashboardPage onScanClick={() => setNotice('Photo scanning is coming soon. For now, add items to your pantry manually.')} />
        {notice && (
          <div className="toast" role="status">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
