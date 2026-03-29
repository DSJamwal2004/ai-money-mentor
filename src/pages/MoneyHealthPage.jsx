import React, { useState } from 'react'
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer } from 'recharts'
import { CheckCircle, AlertTriangle } from 'lucide-react'
import { SupervisorAgent, ComplianceAgent } from '../agents/index'
import { AgentThinking, ScoreRing, SectionHeader, fmtINR } from '../components/Shared'

const defaultForm = {
  income: 80000,
  expenses: 40000,
  emi: 10000,
  savings: 200000,
  insuranceCover: 5000000,
  emergencyFund: 150000,
  investments: 300000,
}

const dimensionLabels = {
  emergency: 'Emergency Fund',
  insurance: 'Insurance',
  investment: 'Investments',
  debtHealth: 'Debt Health',
  savingsRate: 'Savings Rate',
  taxEfficiency: 'Tax Efficiency',
}

export default function MoneyHealthPage() {
  const [form, setForm] = useState(defaultForm)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [activeAgent, setActiveAgent] = useState('')

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: parseFloat(e.target.value) || 0 }))

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setActiveAgent('Financial Planning Agent')
    const res = await SupervisorAgent.dispatch('money_health', form)
    setActiveAgent('Compliance Agent')
    await new Promise(r => setTimeout(r, 400))
    setLoading(false)
    setResult(res)
  }

  const radarData = result
    ? Object.entries(result.scores).map(([k, v]) => ({ subject: dimensionLabels[k], A: Math.round(v) }))
    : []

  const scoreColor = result
    ? result.overall >= 75 ? 'text-jade-500' : result.overall >= 50 ? 'text-gold-600' : 'text-ruby-500'
    : ''

  return (
    <div className="fade-up">
      <SectionHeader
        title="Money Health Score"
        subtitle="Get a comprehensive financial wellness check across 6 dimensions in under 5 minutes."
      />

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Form */}
        <div className="card p-6">
          <h2 className="font-display text-xl font-bold text-ink-900 mb-5">Your Financial Profile</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            {[
              { k: 'income', label: 'Monthly Income (₹)', placeholder: '80000' },
              { k: 'expenses', label: 'Monthly Expenses (₹)', placeholder: '40000' },
              { k: 'emi', label: 'Monthly EMI / Loan payments (₹)', placeholder: '10000' },
              { k: 'savings', label: 'Total Savings (₹)', placeholder: '200000' },
              { k: 'investments', label: 'Total Investments (₹)', placeholder: '300000' },
              { k: 'emergencyFund', label: 'Emergency Fund (₹)', placeholder: '150000' },
              { k: 'insuranceCover', label: 'Life Insurance Cover (₹)', placeholder: '5000000' },
            ].map(({ k, label, placeholder }) => (
              <div key={k}>
                <label className="label">{label}</label>
                <input
                  type="number"
                  className="input-field"
                  value={form[k]}
                  onChange={set(k)}
                  placeholder={placeholder}
                />
              </div>
            ))}

            {loading && <AgentThinking agentName={activeAgent} />}

            <button type="submit" className="btn-gold w-full" disabled={loading}>
              {loading ? 'Agents Working…' : 'Calculate My Health Score'}
            </button>
          </form>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-4 fade-up">
            {/* Overall Score */}
            <div className="card p-6 flex items-center gap-8">
              <ScoreRing score={result.overall} size={140} label="Health Score" />
              <div>
                <p className="text-ink-700/50 text-sm mb-1">Your Financial Health</p>
                <p className={`font-display font-bold text-4xl ${scoreColor}`}>
                  {result.overall >= 75 ? 'Excellent' : result.overall >= 50 ? 'Fair' : 'Needs Work'}
                </p>
                <p className="text-sm text-ink-700/60 mt-2">
                  Monthly surplus: <span className="font-semibold text-jade-600">{fmtINR(result.monthlySavings)}</span>
                </p>
              </div>
            </div>

            {/* Radar Chart */}
            <div className="card p-5">
              <p className="font-semibold text-ink-800 mb-3">Score Breakdown</p>
              <ResponsiveContainer width="100%" height={220}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#F5E6D0" />
                  <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: '#7C5C2E' }} />
                  <Radar name="Score" dataKey="A" stroke="#D97706" fill="#D97706" fillOpacity={0.25} strokeWidth={2} />
                </RadarChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {Object.entries(result.scores).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between bg-amber-50 rounded-lg px-3 py-2">
                    <span className="text-xs text-ink-700/60">{dimensionLabels[k]}</span>
                    <span className={`text-xs font-bold ${v >= 70 ? 'text-jade-600' : v >= 40 ? 'text-gold-600' : 'text-ruby-500'}`}>
                      {Math.round(v)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Suggestions */}
            {result.suggestions.length > 0 && (
              <div className="card p-5">
                <p className="font-semibold text-ink-800 mb-3 flex items-center gap-2">
                  <AlertTriangle size={16} className="text-gold-600" /> Action Items
                </p>
                <ul className="space-y-2">
                  {result.suggestions.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-ink-700/70">
                      <div className="w-5 h-5 rounded-full bg-gold-100 text-gold-700 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                        {i + 1}
                      </div>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.suggestions.length === 0 && (
              <div className="card p-5 flex items-center gap-3 bg-jade-500/5 border-jade-200">
                <CheckCircle size={20} className="text-jade-500 flex-shrink-0" />
                <p className="text-sm text-jade-700">Your finances are in great shape! Keep up the excellent habits.</p>
              </div>
            )}

            {/* Compliance disclaimer */}
            <p className="text-xs text-ink-700/40 bg-amber-50 rounded-xl p-3 border border-amber-100">
              🛡️ <strong>Compliance Agent:</strong> {ComplianceAgent.disclaimer}
            </p>
          </div>
        )}

        {!result && !loading && (
          <div className="card p-10 flex flex-col items-center justify-center text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gold-100 flex items-center justify-center">
              <ScoreRing score={0} size={60} label="" />
            </div>
            <p className="text-ink-700/50">Fill in your details to see your score</p>
          </div>
        )}
      </div>
    </div>
  )
}
