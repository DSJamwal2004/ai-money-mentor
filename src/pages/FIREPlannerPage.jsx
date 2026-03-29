import React, { useState } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine
} from 'recharts'
import { Flame, CheckCircle } from 'lucide-react'
import { SupervisorAgent } from '../agents/index'
import { AgentThinking, StatCard, SectionHeader, fmtINR } from '../components/Shared'

const defaultForm = {
  age: 30,
  targetRetirementAge: 50,
  income: 100000,
  expenses: 60000,
  existingInvestments: 500000,
}

const CustomTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-ink-900 text-white rounded-xl px-4 py-3 text-sm shadow-xl border border-amber-900/30">
        <p className="text-amber-300 font-medium">{payload[0]?.payload?.label}</p>
        <p>Corpus: <span className="text-gold-400 font-bold">{fmtINR(payload[0]?.value || 0)}</span></p>
      </div>
    )
  }
  return null
}

export default function FIREPlannerPage() {
  const [form, setForm] = useState(defaultForm)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: parseFloat(e.target.value) || 0 }))

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    const res = await SupervisorAgent.dispatch('fire_plan', form)
    setLoading(false)
    setResult(res)
  }

  const chartData = result?.milestones?.map(m => ({
    label: m.label,
    corpus: m.corpus,
    fire: result.fireNumber,
  })) || []

  return (
    <div className="fade-up">
      <SectionHeader
        title="FIRE Path Planner"
        subtitle="Financial Independence, Retire Early — your personalised month-by-month roadmap."
      />

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Form */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-5">
            <Flame size={18} className="text-orange-500" />
            <h2 className="font-display text-xl font-bold text-ink-900">Your FIRE Inputs</h2>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            {[
              { k: 'age', label: 'Current Age', placeholder: '30', type: 'number' },
              { k: 'targetRetirementAge', label: 'Target Retirement Age', placeholder: '50', type: 'number' },
              { k: 'income', label: 'Monthly Income (₹)', placeholder: '100000', type: 'number' },
              { k: 'expenses', label: 'Monthly Expenses (₹)', placeholder: '60000', type: 'number' },
              { k: 'existingInvestments', label: 'Existing Investments (₹)', placeholder: '500000', type: 'number' },
            ].map(({ k, label, placeholder, type }) => (
              <div key={k}>
                <label className="label">{label}</label>
                <input
                  type={type}
                  className="input-field"
                  value={form[k]}
                  onChange={set(k)}
                  placeholder={placeholder}
                />
              </div>
            ))}

            <div className="bg-amber-50 rounded-xl p-3 border border-amber-100 text-xs text-ink-700/60">
              Assumes: 12% equity returns · 6% inflation · 4% withdrawal rate (FIRE rule)
            </div>

            {loading && <AgentThinking agentName="Financial Planning Agent" />}

            <button type="submit" className="btn-gold w-full" disabled={loading}>
              {loading ? 'Calculating FIRE Plan…' : 'Generate My FIRE Roadmap'}
            </button>
          </form>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-4 fade-up">
            {result.isAlreadyFIRE ? (
              <div className="card p-6 text-center border-jade-200 bg-jade-500/5">
                <CheckCircle size={48} className="text-jade-500 mx-auto mb-3" />
                <p className="font-display text-2xl font-bold text-jade-600">You're already FIRE-ready! 🎉</p>
                <p className="text-sm text-ink-700/60 mt-2">Your existing corpus will exceed your FIRE number by retirement.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <StatCard
                  label="Monthly SIP Required"
                  value={fmtINR(result.sipRequired)}
                  sub="to reach FIRE"
                  color="gold"
                />
                <StatCard
                  label="FIRE Number"
                  value={fmtINR(result.fireNumber)}
                  sub="total corpus needed"
                  color="red"
                />
                <StatCard
                  label="Years to FIRE"
                  value={`${result.yearsToRetirement} yrs`}
                  sub={`Retire at ${form.targetRetirementAge}`}
                  color="blue"
                />
                <StatCard
                  label="Future Monthly Spend"
                  value={fmtINR(result.futureMonthlyExpenses)}
                  sub="inflation-adjusted"
                  color="green"
                />
              </div>
            )}

            {/* Corpus Growth Chart */}
            {chartData.length > 0 && (
              <div className="card p-5">
                <p className="font-semibold text-ink-800 mb-4">Corpus Growth Journey</p>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="corpusGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D97706" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#D97706" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F5E6D0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7C5C2E' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#7C5C2E' }} tickFormatter={v => fmtINR(v)} width={70} />
                    <Tooltip content={<CustomTooltip />} />
                    <ReferenceLine y={result.fireNumber} stroke="#EF4444" strokeDasharray="5 5" label={{ value: 'FIRE Target', fill: '#EF4444', fontSize: 11 }} />
                    <Area type="monotone" dataKey="corpus" stroke="#D97706" strokeWidth={2.5} fill="url(#corpusGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Milestones */}
            <div className="card p-5">
              <p className="font-semibold text-ink-800 mb-3">Milestone Breakdown</p>
              <div className="space-y-2">
                {result.milestones.map((m, i) => {
                  const pct = Math.min(100, (m.corpus / result.fireNumber) * 100)
                  return (
                    <div key={i} className="flex items-center gap-3">
                      <span className="text-xs text-ink-700/50 w-14 shrink-0">{m.label}</span>
                      <div className="flex-1 bg-amber-100 rounded-full h-2 overflow-hidden">
                        <div className="h-2 rounded-full bg-gold-500 transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs font-mono text-gold-700 w-20 text-right">{fmtINR(m.corpus)}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {!result && !loading && (
          <div className="card p-10 flex flex-col items-center justify-center text-center gap-4">
            <Flame size={40} className="text-orange-300" />
            <p className="text-ink-700/50">Enter your details to map your path to financial independence</p>
          </div>
        )}
      </div>
    </div>
  )
}
