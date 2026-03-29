import React from 'react'
import { Bot, Shield, TrendingUp, FileSearch, Brain } from 'lucide-react'

// ── Agent Thinking Indicator ──────────────────────────────────
export function AgentThinking({ agentName = "Supervisor Agent" }) {
  const icons = {
    "Supervisor Agent": Brain,
    "Financial Planning Agent": TrendingUp,
    "Tax Agent": Shield,
    "Data Parsing Agent": FileSearch,
  }
  const Icon = icons[agentName] || Bot

  return (
    <div className="flex items-center gap-3 bg-ink-900/5 border border-amber-200 rounded-xl px-4 py-3 w-fit">
      <div className="w-7 h-7 rounded-lg bg-gold-600/10 flex items-center justify-center">
        <Icon size={14} className="text-gold-600" />
      </div>
      <div>
        <p className="text-xs text-ink-700/60 mb-0.5">{agentName}</p>
        <div className="agent-thinking flex gap-1.5">
          {[0,1,2].map(i => (
            <span key={i} className="w-1.5 h-1.5 rounded-full bg-gold-600 inline-block" />
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Score Ring ────────────────────────────────────────────────
export function ScoreRing({ score, size = 160, label = "Score" }) {
  const radius = (size - 20) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (score / 100) * circumference

  const color = score >= 75 ? '#10B981' : score >= 50 ? '#D97706' : '#EF4444'
  const bg = score >= 75 ? '#D1FAE5' : score >= 50 ? '#FEF3C7' : '#FEE2E2'

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size/2} cy={size/2} r={radius} fill="none" stroke="#F5E6D0" strokeWidth="10" />
        <circle
          cx={size/2} cy={size/2} r={radius}
          fill="none" stroke={color} strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="score-ring"
        />
      </svg>
      <div className="absolute text-center">
        <p className="font-display font-bold text-3xl text-ink-900">{score}</p>
        <p className="text-xs text-ink-700/50 font-medium">{label}</p>
      </div>
    </div>
  )
}

// ── Stat Card ─────────────────────────────────────────────────
export function StatCard({ label, value, sub, color = "gold" }) {
  const colors = {
    gold: "text-gold-600",
    green: "text-jade-500",
    red: "text-ruby-500",
    blue: "text-blue-500",
  }
  return (
    <div className="metric-card">
      <p className="text-xs text-ink-700/50 font-medium uppercase tracking-wide">{label}</p>
      <p className={`font-display font-bold text-2xl ${colors[color]}`}>{value}</p>
      {sub && <p className="text-xs text-ink-700/40">{sub}</p>}
    </div>
  )
}

// ── Agent Badge ───────────────────────────────────────────────
export function AgentBadge({ name, active }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
      active
        ? 'bg-gold-600/10 text-gold-700 border-gold-300'
        : 'bg-white/50 text-ink-700/40 border-amber-100'
    }`}>
      <div className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-gold-500' : 'bg-gray-300'}`} />
      {name}
    </div>
  )
}

// ── Format helpers ────────────────────────────────────────────
export function fmtINR(n) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`
  return `₹${n.toLocaleString('en-IN')}`
}

export function SectionHeader({ title, subtitle }) {
  return (
    <div className="mb-6">
      <h1 className="font-display text-3xl font-bold text-ink-900">{title}</h1>
      {subtitle && <p className="text-ink-700/50 mt-1">{subtitle}</p>}
    </div>
  )
}
