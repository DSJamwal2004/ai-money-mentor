import React, { useState } from 'react'
import { Routes, Route, NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Flame, Calculator, PieChart, Menu, X, IndianRupee, Bot } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import MoneyHealthPage from './pages/MoneyHealthPage'
import FIREPlannerPage from './pages/FIREPlannerPage'
import TaxWizardPage from './pages/TaxWizardPage'
import PortfolioPage from './pages/PortfolioPage'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/health', label: 'Health Score', icon: IndianRupee },
  { to: '/fire', label: 'FIRE Planner', icon: Flame },
  { to: '/tax', label: 'Tax Wizard', icon: Calculator },
  { to: '/portfolio', label: 'Portfolio', icon: PieChart },
]

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="min-h-screen bg-cream font-body">
      {/* Top Navigation */}
      <nav className="sticky top-0 z-50 bg-ink-900 border-b border-amber-900/40 shadow-xl">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gold-600 flex items-center justify-center pulse-gold">
              <Bot size={18} className="text-white" />
            </div>
            <div>
              <span className="font-display text-white font-bold text-lg leading-none">AI Money Mentor</span>
              <span className="block text-amber-400/60 text-xs font-mono">ET AI Hackathon 2026</span>
            </div>
          </div>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-gold-600/20 text-gold-400 border border-gold-600/30'
                      : 'text-amber-100/60 hover:text-amber-100 hover:bg-white/5'
                  }`
                }
              >
                <Icon size={15} />
                {label}
              </NavLink>
            ))}
          </div>

          {/* Mobile menu button */}
          <button
            className="md:hidden text-amber-100/80 hover:text-white"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {/* Mobile Menu */}
        {menuOpen && (
          <div className="md:hidden bg-ink-800 border-t border-amber-900/30 px-4 pb-4 pt-2 flex flex-col gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium ${
                    isActive ? 'bg-gold-600/20 text-gold-400' : 'text-amber-100/60 hover:text-amber-100'
                  }`
                }
              >
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>

      {/* Page Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/health" element={<MoneyHealthPage />} />
          <Route path="/fire" element={<FIREPlannerPage />} />
          <Route path="/tax" element={<TaxWizardPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
        </Routes>
      </main>

      {/* Footer */}
      <footer className="text-center py-6 text-xs text-amber-900/40 border-t border-amber-100 mt-8">
        AI Money Mentor — ET AI Hackathon 2026 &nbsp;·&nbsp; For educational purposes only. Not SEBI-registered financial advice.
      </footer>
    </div>
  )
}
