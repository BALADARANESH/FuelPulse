import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, CartesianGrid
} from 'recharts'
import { formatCurrency, formatDistance, formatNumber, formatMileage } from '../../lib/formatters'

// Color palettes
const COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#64748b']

const CustomTooltip = ({ active, payload, label, formatter, unit = '' }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-navy-900/95 border border-navy-700 p-3 rounded-xl shadow-2xl backdrop-blur-md text-xs">
        <p className="font-bold text-white mb-1.5 border-b border-navy-800 pb-1">{label}</p>
        {payload.map((item, index) => (
          <div key={index} className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}:
            </span>
            <span className="font-extrabold text-white">
              {formatter ? formatter(item.value) : `${formatNumber(item.value)} ${unit}`}
            </span>
          </div>
        ))}
      </div>
    )
  }
  return null
}

/* 1. Monthly Fuel Expenditure (Bar Chart) */
export const MonthlyExpenseChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No expense data available</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
          <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
          <YAxis stroke="#64748b" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v}`} />
          <Tooltip content={<CustomTooltip formatter={(v) => formatCurrency(v)} />} />
          <Bar dataKey="totalExpense" name="Expenditure" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 2. Monthly Distance Travelled (Line Chart) */
export const MonthlyDistanceChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No trip distance data available</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
          <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
          <YAxis stroke="#64748b" fontSize={11} tickLine={false} tickFormatter={(v) => `${v} km`} />
          <Tooltip content={<CustomTooltip formatter={(v) => formatDistance(v)} />} />
          <Line type="monotone" dataKey="totalDistance" name="Distance" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981' }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 3. Monthly Mileage Performance (Line Chart) */
export const MonthlyMileageChart = ({ data = [], fuelType = 'Petrol' }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No mileage data recorded for this period</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
          <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
          <YAxis stroke="#64748b" fontSize={11} tickLine={false} domain={['auto', 'auto']} />
          <Tooltip content={<CustomTooltip formatter={(v) => formatMileage(v, fuelType)} />} />
          <Line type="monotone" dataKey="mileage" name="Mileage" stroke="#f59e0b" strokeWidth={3} dot={{ r: 4, fill: '#f59e0b' }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 4. Fuel Quantity Purchased per Month (Bar Chart) */
export const MonthlyQuantityChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No fuel quantity data available</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
          <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
          <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
          <Tooltip content={<CustomTooltip formatter={(v) => `${formatNumber(v, 2)} Units`} />} />
          <Bar dataKey="totalFuel" name="Quantity" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 5. Fuel Expense Distribution by Vehicle (Pie Chart) */
export const VehicleExpensePieChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No vehicle expense distribution data</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="amount"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={80}
            innerRadius={45}
            paddingAngle={4}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip formatter={(v) => formatCurrency(v)} />} />
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value) => <span className="text-xs text-slate-300 font-medium">{value}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 6. Fuel Station Usage (Pie Chart) */
export const StationUsagePieChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No fuel station data</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="count"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={80}
            innerRadius={40}
            paddingAngle={3}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip formatter={(v) => `${v} refuels`} />} />
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value) => <span className="text-xs text-slate-300 font-medium truncate max-w-[120px] inline-block">{value}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 7. Cost Per Kilometre Comparison (Bar Chart) */
export const CostPerKmChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No cost/km comparison data</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
          <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
          <YAxis stroke="#64748b" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v}`} />
          <Tooltip content={<CustomTooltip formatter={(v) => `${formatCurrency(v)}/km`} />} />
          <Bar dataKey="costPerKm" name="Cost per km" fill="#ec4899" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 8. Yearly Fuel Expenditure Comparison (Bar Chart) */
export const YearlyExpenseChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No yearly expense data</div>
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
          <XAxis dataKey="year" stroke="#64748b" fontSize={11} tickLine={false} />
          <YAxis stroke="#64748b" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v}`} />
          <Tooltip content={<CustomTooltip formatter={(v) => formatCurrency(v)} />} />
          <Bar dataKey="totalExpense" name="Annual Spend" fill="#06b6d4" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
