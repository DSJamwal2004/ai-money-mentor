import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Flame, Calculator, PieChart, IndianRupee, Sparkles, TrendingUp, Shield, Brain, FileSearch } from 'lucide-react'

const features = [
  {
    to: '/health',
    icon: IndianRupee,
    title: 'Money Health Score',
    desc: '5-minute financial wellness check across 6 dimensions',
    color: 'from-amber-400/20 to-amber-600/5',
    accent: 'text-gold-600',
    badge: 'Most Popular',
  },
  {
    to: '/fire',
    icon: Flame,
    title: 'FIRE Path Planner',
    desc: 'Month-by-month roadmap to financial independence',
    color: 'from-orange-400/20 to-red-500/5',
    accent: 'text-orange-600',
    badge: null,
  },
  {
    to: '/tax',
    icon: Calculator,
    title: 'Tax Wizard',
    desc: 'Old vs New regime — find your ideal tax strategy',
    color: 'from-blue-400/20 to-blue-600/5',
    accent: 'text-blue-600',
    badge: 'Saves ₹ instantly',
  },
  {
    to: '/portfolio',
    icon: PieChart,
    title: 'Portfolio X-Ray',
    desc: 'Upload CAS statement for XIRR, overlap & rebalancing',
    color: 'from-emerald-400/20 to-emerald-600/5',
    accent: 'text-emerald-600',
    badge: null,
  },
]

const agents = [
  { name: 'Supervisor Agent', icon: Brain, desc: 'Orchestrates all tasks & decisions' },
  { name: 'Financial Planning Agent', icon: TrendingUp, desc: 'FIRE math & health scoring' },
  { name: 'Tax Agent', icon: Shield, desc: 'Regime comparison & deductions' },
  { name: 'Data Parsing Agent', icon: FileSearch, desc: 'Parses CAS / Form 16 data' },
]

const stats = [
  { label: 'Indians without a financial plan', value: '95%', color: 'text-ruby-500' },
  { label: 'Cost of a human financial advisor', value: '₹25K+/yr', color: 'text-ink-700' },
  { label: 'Avg. monthly savings opportunity identified', value: '₹2,000', color: 'text-jade-500' },
  { label: 'Time to your first financial insight', value: '5 min', color: 'text-gold-600' },
]

export default function Dashboard() {
  return (
    <div className="fade-up space-y-10">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-ink-900 p-8 md:p-12">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-600/20 via-transparent to-transparent pointer-events-none" />
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 bg-gold-600/20 border border-gold-600/30 rounded-full px-3 py-1 mb-4">
            <Sparkles size={12} className="text-gold-400" />
            <span className="text-gold-400 text-xs font-medium">ET AI Hackathon 2026 — Problem Statement 9</span>
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-white leading-tight mb-4">
            Your Personal<br/>
            <span className="text-gold-400">AI Money Mentor</span>
          </h1>
          <p className="text-amber-100/60 text-lg leading-relaxed mb-8">
            95% of Indians have no financial plan. AI Money Mentor gives every Indian access to world-class financial guidance — for free.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/health" className="btn-gold flex items-center gap-2">
              Get Your Health Score <ArrowRight size={16} />
            </Link>
            <Link to="/fire" className="btn-outline border-amber-400/40 text-amber-300 hover:bg-white/5">
              Plan FIRE Journey
            </Link>
          </div>
        </div>
      </div>

      {/* Impact Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="card p-4 text-center">
            <p className={`font-display font-bold text-2xl ${s.color}`}>{s.value}</p>
            <p className="text-xs text-ink-700/50 mt-1 leading-snug">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Feature Cards */}
      <div>
        <h2 className="section-title mb-5">What would you like to do?</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {features.map(f => (
            <Link
              key={f.to}
              to={f.to}
              className={`card p-6 bg-gradient-to-br ${f.color} hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 group block`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className={`w-10 h-10 rounded-xl bg-white/60 flex items-center justify-center ${f.accent}`}>
                  <f.icon size={20} />
                </div>
                {f.badge && (
                  <span className="text-xs bg-gold-600/10 text-gold-700 border border-gold-200 px-2 py-0.5 rounded-full font-medium">
                    {f.badge}
                  </span>
                )}
              </div>
              <h3 className="font-display font-bold text-xl text-ink-900 mb-1">{f.title}</h3>
              <p className="text-sm text-ink-700/60">{f.desc}</p>
              <div className={`mt-4 flex items-center gap-1 text-sm font-medium ${f.accent} group-hover:gap-2 transition-all`}>
                Get started <ArrowRight size={14} />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Multi-Agent System */}
      <div className="card-dark p-6">
        <div className="flex items-center gap-2 mb-5">
          <Brain size={18} className="text-gold-400" />
          <h2 className="font-display text-xl font-bold text-white">Powered by Multi-Agent AI</h2>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          {agents.map(a => (
            <div key={a.name} className="flex items-center gap-3 bg-white/5 rounded-xl p-4 border border-white/10">
              <div className="w-8 h-8 rounded-lg bg-gold-600/20 flex items-center justify-center">
                <a.icon size={15} className="text-gold-400" />
              </div>
              <div>
                <p className="text-white text-sm font-medium">{a.name}</p>
                <p className="text-amber-100/40 text-xs">{a.desc}</p>
              </div>
              <div className="ml-auto w-2 h-2 rounded-full bg-jade-500" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
