import React, { useState } from 'react'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'
import { Upload, PieChart as PieIcon, CheckCircle, AlertCircle } from 'lucide-react'
import { SupervisorAgent, DataParsingAgent } from '../agents/index'
import { AgentThinking, StatCard, SectionHeader, fmtINR } from '../components/Shared'

const COLORS = ['#D97706', '#10B981', '#3B82F6', '#8B5CF6', '#EF4444', '#F97316']

const CustomTooltip = ({ active, payload }) => {
  if (active && payload?.[0]) {
    return (
      <div className="bg-ink-900 text-white rounded-xl px-4 py-2 text-sm shadow-xl border border-amber-900/30">
        <p className="text-amber-300">{payload[0].name}</p>
        <p>Value: <span className="text-gold-400 font-bold">{fmtINR(payload[0].value)}</span></p>
      </div>
    )
  }
  return null
}

export default function PortfolioPage() {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [fileName, setFileName] = useState(null)
  const [error, setError] = useState(null)

  async function handleFile(e) {
    const file = e.target.files[0]
    if (!file) return
    setFileName(file.name)
    setError(null)
    setLoading(true)

    try {
      const text = await file.text()
      const json = JSON.parse(text)
      const res = await SupervisorAgent.dispatch('parse_portfolio', json)
      if (res.parsed) setResult(res)
      else setError(res.error)
    } catch (err) {
      setError('Invalid JSON file. Please use valid CAS JSON format or try the mock data.')
    }
    setLoading(false)
  }

  async function loadMockData() {
    setLoading(true)
    setFileName('mock-cas-statement.json')
    setError(null)
    const mockData = DataParsingAgent.getMockCASData()
    const res = await SupervisorAgent.dispatch('parse_portfolio', mockData)
    setResult(res)
    setLoading(false)
  }

  // Chart data
  const categoryData = result
    ? Object.entries(
        result.holdings.reduce((acc, h) => {
          acc[h.category] = (acc[h.category] || 0) + h.value
          return acc
        }, {})
      ).map(([name, value]) => ({ name, value }))
    : []

  const holdingsBarData = result?.holdings.map(h => ({
    name: h.scheme.split(' ').slice(0, 3).join(' '),
    value: h.value,
    invested: h.invested,
  })) || []

  const returns = result ? ((result.totalValue - result.totalInvested) / result.totalInvested * 100).toFixed(1) : 0

  return (
    <div className="fade-up">
      <SectionHeader
        title="Portfolio X-Ray"
        subtitle="Upload your CAMS/KFintech CAS JSON for instant XIRR, allocation analysis & rebalancing."
      />

      {/* Upload Zone */}
      <div className="card p-6 mb-6">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <label className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-amber-200 rounded-2xl p-8 cursor-pointer hover:border-gold-400 hover:bg-amber-50/50 transition-all group">
            <Upload size={28} className="text-amber-300 group-hover:text-gold-500 mb-2 transition-colors" />
            <p className="text-sm font-medium text-ink-700/70 group-hover:text-ink-900">
              {fileName ? fileName : 'Upload CAS JSON file'}
            </p>
            <p className="text-xs text-ink-700/40 mt-1">CAMS / KFintech / casparser format</p>
            <input type="file" accept=".json" className="hidden" onChange={handleFile} />
          </label>

          <div className="flex items-center gap-3 text-ink-700/30 text-sm">
            <span className="hidden sm:block">or</span>
          </div>

          <button onClick={loadMockData} className="btn-outline w-full sm:w-auto" disabled={loading}>
            Load Demo Portfolio
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 bg-ruby-500/5 border border-ruby-200 rounded-xl p-3 mt-3 text-sm text-ruby-600">
            <AlertCircle size={15} /> {error}
          </div>
        )}
      </div>

      {loading && (
        <div className="flex justify-center py-8">
          <AgentThinking agentName="Data Parsing Agent" />
        </div>
      )}

      {result && (
        <div className="space-y-5 fade-up">
          {/* Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Total Value" value={fmtINR(result.totalValue)} sub="current market value" color="gold" />
            <StatCard label="Total Invested" value={fmtINR(result.totalInvested)} sub="amount deployed" color="blue" />
            <StatCard
              label="Approx XIRR"
              value={`${result.xirr}%`}
              sub="annualised returns"
              color={result.xirr > 12 ? 'green' : result.xirr > 0 ? 'gold' : 'red'}
            />
            <StatCard
              label="Total Returns"
              value={`${returns}%`}
              sub="absolute gain/loss"
              color={parseFloat(returns) > 0 ? 'green' : 'red'}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            {/* Pie Chart */}
            <div className="card p-5">
              <p className="font-semibold text-ink-800 mb-4 flex items-center gap-2">
                <PieIcon size={15} /> Category Allocation
              </p>
              <div className="flex items-center gap-4">
                <ResponsiveContainer width="55%" height={200}>
                  <PieChart>
                    <Pie data={categoryData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" paddingAngle={3}>
                      {categoryData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex flex-col gap-2 flex-1">
                  {categoryData.map((d, i) => (
                    <div key={d.name} className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="text-xs text-ink-700/70 flex-1">{d.name}</span>
                      <span className="text-xs font-mono text-ink-800 font-medium">
                        {((d.value / result.totalValue) * 100).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Holdings Value Chart */}
            <div className="card p-5">
              <p className="font-semibold text-ink-800 mb-4">Fund Performance</p>
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={holdingsBarData} layout="vertical" barSize={10}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F5E6D0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 9, fill: '#7C5C2E' }} tickFormatter={v => fmtINR(v)} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: '#7C5C2E' }} width={90} />
                  <Tooltip formatter={v => fmtINR(v)} />
                  <Bar dataKey="invested" name="Invested" fill="#FDE68A" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="value" name="Current Value" fill="#D97706" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Holdings Table */}
          <div className="card p-5">
            <p className="font-semibold text-ink-800 mb-4">Holdings Detail</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-amber-100">
                    {['Scheme', 'AMC', 'Category', 'Units', 'NAV', 'Value', 'Gain/Loss'].map(h => (
                      <th key={h} className="text-left py-2 px-2 text-xs text-ink-700/50 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-50">
                  {result.holdings.map((h, i) => {
                    const gain = h.value - h.invested
                    const gainPct = h.invested > 0 ? ((gain / h.invested) * 100).toFixed(1) : 0
                    return (
                      <tr key={i} className="hover:bg-amber-50/50">
                        <td className="py-2.5 px-2 text-ink-800 font-medium max-w-[200px]">
                          <span className="line-clamp-2 text-xs leading-snug">{h.scheme}</span>
                        </td>
                        <td className="py-2.5 px-2 text-xs text-ink-700/60">{h.amc}</td>
                        <td className="py-2.5 px-2">
                          <span className="text-xs bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-full">{h.category}</span>
                        </td>
                        <td className="py-2.5 px-2 font-mono text-xs text-ink-700">{h.units.toFixed(3)}</td>
                        <td className="py-2.5 px-2 font-mono text-xs text-ink-700">₹{h.nav.toFixed(2)}</td>
                        <td className="py-2.5 px-2 font-mono text-xs font-medium">{fmtINR(Math.round(h.value))}</td>
                        <td className={`py-2.5 px-2 font-mono text-xs font-bold ${gain >= 0 ? 'text-jade-600' : 'text-ruby-500'}`}>
                          {gain >= 0 ? '+' : ''}{gainPct}%
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* AI Rebalancing Note */}
          <div className="card p-5 bg-gold-50/50 border-gold-200">
            <div className="flex items-start gap-3">
              <CheckCircle size={18} className="text-gold-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-ink-800 mb-1">AI Rebalancing Suggestion</p>
                <p className="text-sm text-ink-700/70">
                  {categoryData.length > 0 && categoryData[0].value / result.totalValue > 0.7
                    ? `Your portfolio is heavily concentrated in ${categoryData[0].name} (${((categoryData[0].value / result.totalValue) * 100).toFixed(0)}%). Consider diversifying into debt funds or international equity for better risk management.`
                    : 'Your portfolio appears reasonably diversified. Continue your SIPs and review annually. Consider adding international exposure for further diversification.'
                  }
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
