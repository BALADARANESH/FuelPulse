import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, CartesianGrid
} from 'recharts'
import { formatCurrency, formatDistance, formatNumber, formatMileage } from '../../lib/formatters'

// Warm Coastal Horizon chart colors (#619DC6, #F4BAA3, #A6C8E2, #2E9E7F, ...)
const COLORS = ['#619DC6', '#F4BAA3', '#A6C8E2', '#2E9E7F', '#E07F5B', '#4F89B2', '#8AB8DA', '#64748B']
const BAR_CURSOR = { fill: 'rgba(97, 157, 198, 0.14)', radius: 8 }
const LINE_CURSOR = { stroke: '#619DC6', strokeWidth: 1.5, strokeDasharray: '4 4' }

const CustomTooltip = ({ active, payload, label, formatter, unit = '' }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#152432] border border-[#2A4359] p-3 rounded-xl shadow-xl text-xs">
        <p className="font-bold text-[#F4F0E2] mb-1.5 border-b border-[#2A4359] pb-1">{label}</p>
        {payload.map((item, index) => (
          <div key={index} className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 text-[#A6C8E2]">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}:
            </span>
            <span className="font-extrabold text-[#F4F0E2]">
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
  const normalized = data.map((d) => ({
    ...d,
    totalExpense: d.totalExpense ?? d.totalCost ?? 0,
  }))
  return (
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <BarChart data={normalized} margin={{ top: 10, right: 10, left: -10, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid strokeDasharray="3 3" stroke="#619DC6" opacity={0.2} />
          <XAxis dataKey="label" stroke="#619DC6" fontSize={11} tickLine={false} />
          <YAxis stroke="#619DC6" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v}`} />
          <Tooltip cursor={BAR_CURSOR} content={<CustomTooltip formatter={(v) => formatCurrency(v)} />} />
          <Bar isAnimationActive={false} maxBarSize={48} dataKey="totalExpense" name="Expenditure" fill="#619DC6" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 2. Monthly Distance Travelled (Line Chart) */
export const MonthlyDistanceChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No trip distance data available</div>
  return (
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#619DC6" opacity={0.2} />
          <XAxis dataKey="label" stroke="#619DC6" fontSize={11} tickLine={false} />
          <YAxis stroke="#619DC6" fontSize={11} tickLine={false} tickFormatter={(v) => `${v} km`} />
          <Tooltip cursor={LINE_CURSOR} content={<CustomTooltip formatter={(v) => formatDistance(v)} />} />
          <Line isAnimationActive={false} type="monotone" dataKey="totalDistance" name="Distance" stroke="#A6C8E2" strokeWidth={3} dot={{ r: 4, fill: '#A6C8E2' }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 3. Monthly Mileage Performance (Line Chart) */
export const MonthlyMileageChart = ({ data = [], fuelType = 'Petrol' }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No mileage data recorded for this period</div>
  return (
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#619DC6" opacity={0.2} />
          <XAxis dataKey="label" stroke="#619DC6" fontSize={11} tickLine={false} />
          <YAxis stroke="#619DC6" fontSize={11} tickLine={false} domain={['auto', 'auto']} />
          <Tooltip cursor={LINE_CURSOR} content={<CustomTooltip formatter={(v) => formatMileage(v, fuelType)} />} />
          <Line isAnimationActive={false} type="monotone" dataKey="mileage" name="Mileage" stroke="#F4BAA3" strokeWidth={3} dot={{ r: 4, fill: '#F4BAA3' }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 4. Fuel Quantity Purchased per Month (Bar Chart) */
export const MonthlyQuantityChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No fuel quantity data available</div>
  return (
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid strokeDasharray="3 3" stroke="#619DC6" opacity={0.2} />
          <XAxis dataKey="label" stroke="#619DC6" fontSize={11} tickLine={false} />
          <YAxis stroke="#619DC6" fontSize={11} tickLine={false} />
          <Tooltip cursor={BAR_CURSOR} content={<CustomTooltip formatter={(v) => `${formatNumber(v, 2)} Units`} />} />
          <Bar isAnimationActive={false} maxBarSize={48} dataKey="totalFuel" name="Quantity" fill="#A6C8E2" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 5. Fuel Expense Distribution by Vehicle (Pie Chart) */
export const VehicleExpensePieChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No vehicle expense distribution data</div>
  return (
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <PieChart>
          <Pie
            isAnimationActive={false}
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
            formatter={(value) => <span className="text-xs font-medium">{value}</span>}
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
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <PieChart>
          <Pie
            isAnimationActive={false}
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
            formatter={(value) => <span className="text-xs font-medium truncate max-w-[120px] inline-block">{value}</span>}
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
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid strokeDasharray="3 3" stroke="#619DC6" opacity={0.2} />
          <XAxis dataKey="label" stroke="#619DC6" fontSize={11} tickLine={false} />
          <YAxis stroke="#619DC6" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v}`} />
          <Tooltip cursor={BAR_CURSOR} content={<CustomTooltip formatter={(v) => `${formatCurrency(v)}/km`} />} />
          <Bar isAnimationActive={false} maxBarSize={48} dataKey="costPerKm" name="Cost per km" fill="#F4BAA3" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 8. Yearly Fuel Expenditure Comparison (Bar Chart) */
export const YearlyExpenseChart = ({ data = [] }) => {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-xs text-slate-500">No yearly expense data</div>
  return (
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid strokeDasharray="3 3" stroke="#619DC6" opacity={0.2} />
          <XAxis dataKey="year" stroke="#619DC6" fontSize={11} tickLine={false} />
          <YAxis stroke="#619DC6" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v}`} />
          <Tooltip cursor={BAR_CURSOR} content={<CustomTooltip formatter={(v) => formatCurrency(v)} />} />
          <Bar isAnimationActive={false} maxBarSize={48} dataKey="totalExpense" name="Annual Spend" fill="#619DC6" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* 9. Before Reserve vs After Reserve Distance (Stacked Bar Chart) */
export const ReserveDistanceSplitChart = ({ data = [] }) => {
  const reserveRows = data.filter((d) => (Number(d.beforeReserveKm) || 0) > 0 || (Number(d.afterReserveKm) || 0) > 0)
  if (!reserveRows.length) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-slate-500">
        Enable &ldquo;Reserve Mode&rdquo; on a fuel entry to compare Before Reserve vs After Reserve distance.
      </div>
    )
  }
  return (
    <div className="w-full" style={{ minHeight: 272 }}>
      <ResponsiveContainer width="100%" height={272} minWidth={0} debounce={80}>
        <BarChart data={reserveRows} margin={{ top: 10, right: 10, left: -10, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid strokeDasharray="3 3" stroke="#619DC6" opacity={0.2} />
          <XAxis dataKey="label" stroke="#619DC6" fontSize={11} tickLine={false} />
          <YAxis stroke="#619DC6" fontSize={11} tickLine={false} tickFormatter={(v) => `${v} km`} />
          <Tooltip cursor={BAR_CURSOR} content={<CustomTooltip formatter={(v) => formatDistance(v)} />} />
          <Legend verticalAlign="bottom" height={32} formatter={(v) => <span className="text-xs font-medium">{v}</span>} />
          <Bar isAnimationActive={false} maxBarSize={48} stackId="res" dataKey="beforeReserveKm" name="Before Reserve (Main)" fill="#2E9E7F" radius={[0, 0, 0, 0]} />
          <Bar isAnimationActive={false} maxBarSize={48} stackId="res" dataKey="afterReserveKm" name="After Reserve (Reserve)" fill="#E07F5B" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
