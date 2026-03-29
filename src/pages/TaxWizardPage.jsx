import React, { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { Calculator, CheckCircle, TrendingDown, Lightbulb } from 'lucide-react'
import { SupervisorAgent } from '../agents/index'
import { AgentThinking, SectionHeader, fmtINR } from '../components/Shared'

const defaultForm = {
  grossSalary: 1200000,
  sec80C: 100000,
  sec80D: 15000,
  hra: 120000,
  nps: 30000,
}

export default function TaxWizardPage() {
  const [form, setForm] = useState(defaultForm)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: parseFloat(e.target.value) || 0 }))

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    const res = await SupervisorAgent.dispatch('tax_comparison', {
      grossSalary: form.grossSalary,
      investments: { sec80C: form.sec80C, sec80D: form.sec80D, hra: form.hra, nps: form.nps },
    })
    setLoading(false)
    setResult(res)
  }

  const chartData = result
    ? [
        { name: 'Old Regime', tax: result.oldRegime.tax, cess: result.oldRegime.cess },
        { name: 'New Regime', tax: result.newRegime.tax, cess: result.newRegime.cess },
      ]
    : []

  const isNewBetter = result?.recommended === 'new'

  return (
    <div className="fade-up">
      <SectionHeader
        title="Tax Wizard"
        subtitle="Compare Old vs New tax regime for FY 2025-26 and find the best strategy for you."
      />

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Form */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-5">
            <Calculator size={18} className="text-blue-500" />
            <h2 className="font-display text-xl font-bold text-ink-900">Your Tax Details</h2>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Gross Annual Salary (₹)</label>
              <input type="number" className="input-field" value={form.grossSalary} onChange={set('grossSalary')} />
            </div>

            <div className="bg-amber-50 rounded-xl p-3 border border-amber-100">
              <p className="text-xs font-semibold text-ink-800 mb-3">Deductions (for Old Regime comparison)</p>
              <div className="space-y-3">
                {[
                  { k: 'sec80C', label: 'Section 80C investments (max ₹1.5L)', max: 150000 },
                  { k: 'sec80D', label: 'Section 80D — Health Insurance (max ₹25K)', max: 25000 },
                  { k: 'hra', label: 'HRA Exemption', max: null },
                  { k: 'nps', label: 'NPS — 80CCD(1B) (max ₹50K)', max: 50000 },
                ].map(({ k, label, max }) => (
                  <div key={k}>
                    <label className="label text-xs">{label}</label>
                    <input
                      type="number"
                      className="input-field text-sm py-2"
                      value={form[k]}
                      onChange={set(k)}
                      max={max || undefined}
                    />
                  </div>
                ))}
              </div>
            </div>

            {loading && <AgentThinking agentName="Tax Agent" />}

            <button type="submit" className="btn-gold w-full" disabled={loading}>
              {loading ? 'Calculating…' : 'Compare Tax Regimes'}
            </button>
          </form>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-4 fade-up">
            {/* Recommendation Banner */}
            <div className={`rounded-2xl p-5 border flex items-start gap-4 ${
              isNewBetter ? 'bg-jade-500/5 border-jade-200' : 'bg-blue-500/5 border-blue-200'
            }`}>
              <CheckCircle size={24} className={isNewBetter ? 'text-jade-500 shrink-0' : 'text-blue-500 shrink-0'} />
              <div>
                <p className="font-display font-bold text-xl text-ink-900">
                  {isNewBetter ? '✅ New Tax Regime is better' : '✅ Old Tax Regime is better'}
                </p>
                <p className="text-sm text-ink-700/60 mt-1">
                  You save <strong className="text-jade-600">{fmtINR(result.savings)}</strong> per year by choosing the {result.recommended} regime.
                </p>
              </div>
            </div>

            {/* Comparison Table */}
            <div className="card p-5">
              <p className="font-semibold text-ink-800 mb-4">Detailed Comparison</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-amber-100">
                      <th className="text-left py-2 text-ink-700/50 font-medium">Item</th>
                      <th className="text-right py-2 text-blue-600 font-medium">Old Regime</th>
                      <th className="text-right py-2 text-jade-600 font-medium">New Regime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-50">
                    {[
                      ['Gross Salary', fmtINR(form.grossSalary), fmtINR(form.grossSalary)],
                      ['Deductions', fmtINR(form.grossSalary - result.oldRegime.taxableIncome), fmtINR(form.grossSalary - result.newRegime.taxableIncome)],
                      ['Taxable Income', fmtINR(result.oldRegime.taxableIncome), fmtINR(result.newRegime.taxableIncome)],
                      ['Income Tax', fmtINR(result.oldRegime.tax), fmtINR(result.newRegime.tax)],
                      ['Health & Edu Cess', fmtINR(result.oldRegime.cess), fmtINR(result.newRegime.cess)],
                    ].map(([label, old, nw]) => (
                      <tr key={label} className="hover:bg-amber-50/50">
                        <td className="py-2.5 text-ink-700">{label}</td>
                        <td className="py-2.5 text-right font-mono text-blue-600">{old}</td>
                        <td className="py-2.5 text-right font-mono text-jade-600">{nw}</td>
                      </tr>
                    ))}
                    <tr className="font-bold bg-amber-50">
                      <td className="py-3 text-ink-900">Total Tax Payable</td>
                      <td className="py-3 text-right text-ruby-500 font-mono">{fmtINR(result.oldRegime.total)}</td>
                      <td className="py-3 text-right text-jade-600 font-mono">{fmtINR(result.newRegime.total)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bar Chart */}
            <div className="card p-5">
              <p className="font-semibold text-ink-800 mb-3">Tax Outflow Comparison</p>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} barSize={50}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F5E6D0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#7C5C2E' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#7C5C2E' }} tickFormatter={v => fmtINR(v)} width={65} />
                  <Tooltip formatter={(val) => fmtINR(val)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="tax" name="Income Tax" fill="#D97706" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="cess" name="Cess" fill="#FDE68A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Tax Saving Suggestions */}
            {result.suggestions.length > 0 && (
              <div className="card p-5">
                <p className="font-semibold text-ink-800 mb-3 flex items-center gap-2">
                  <Lightbulb size={16} className="text-gold-600" /> Tax Saving Opportunities
                </p>
                <div className="space-y-2.5">
                  {result.suggestions.map((s, i) => (
                    <div key={i} className="flex items-start gap-3 bg-gold-50 rounded-xl p-3 border border-gold-100">
                      <TrendingDown size={14} className="text-jade-500 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-xs font-bold text-gold-700">Section {s.section}: </span>
                        <span className="text-xs text-ink-700/70">{s.action}</span>
                        <p className="text-xs text-jade-600 font-medium mt-0.5">
                          Potential saving: {fmtINR(Math.round(s.potential * 0.3))} (est. at 30% bracket)
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* FY Note */}
            <p className="text-xs text-ink-700/40 bg-amber-50 rounded-xl p-3 border border-amber-100">
              📅 Based on <strong>FY 2025-26</strong> tax slabs. New regime: ₹75K std. deduction + Section 87A rebate up to ₹12L.
            </p>
          </div>
        )}

        {!result && !loading && (
          <div className="card p-10 flex flex-col items-center justify-center text-center gap-4">
            <Calculator size={40} className="text-blue-200" />
            <p className="text-ink-700/50">Fill your salary details to compare both tax regimes</p>
          </div>
        )}
      </div>
    </div>
  )
}
