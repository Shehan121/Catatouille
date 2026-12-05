import { useState } from 'react'
import { CookingPot, LayoutDashboard, Refrigerator, Settings } from 'lucide-react'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { pantryItems } from './features/pantry/sample-data'
import './App.css'

const navigation = [
  { label: 'Overview', href: '#overview', icon: LayoutDashboard },
  { label: 'Pantry', href: '#pantry', icon: Refrigerator },
  { label: 'Recipes', href: '#recipes', icon: CookingPot },
  { label: 'Equipment', href: '#kitchen', icon: Settings },
]

function App() {
  const [notice, setNotice] = useState('')

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="Catatoile home">
          <CookingPot size={20} strokeWidth={1.7} aria-hidden="true" />
          <span>catatoile</span>
        </a>

        <p className="sidebar-label">Kitchen</p>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map(({ label, href, icon: Icon }, index) => (
            <a
              className={`nav-link${index === 0 ? ' is-active' : ''}`}
              href={href}
              key={label}
              aria-current={index === 0 ? 'page' : undefined}
            >
              <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
              {label === 'Pantry' && <span className="nav-count">{pantryItems.length}</span>}
            </a>
          ))}
        </nav>

        <p className="sidebar-note">Sample pantry · {pantryItems.length} items</p>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <span className="breadcrumb">Overview</span>
          <span className="demo-label">Sample data</span>
        </header>

        <DashboardPage
          onScanClick={() => setNotice('Photo scanning is not connected yet')}
        />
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
