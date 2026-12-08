const StatCard = ({
  icon: Icon,
  label,
  value,
  subtitle = null,
  trend = null,
  color = 'electric',
}) => {
  const colorMap = {
    electric: 'bg-coastal-blue/15 text-coastal-blue dark:text-coastal-sky border-coastal-blue/30',
    emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    amber: 'bg-coastal-peach/25 text-[#A84D30] dark:text-coastal-peach border-coastal-peach/50',
    purple: 'bg-coastal-sky/25 text-[#225073] dark:text-coastal-sky border-coastal-sky/50',
    red: 'bg-fuel-500/15 text-fuel-500 border-fuel-500/30',
  }

  return (
    <div className="card card-hover flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3 mb-2">
        <span className="text-xs font-bold uppercase tracking-wider text-storm-600 dark:text-coastal-sky/80">
          {label}
        </span>
        {Icon && (
          <div className={`p-2 rounded-xl border ${colorMap[color] || colorMap.electric}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="my-1">
        <div className="text-2xl lg:text-3xl font-black text-[#162636] dark:text-coastal-cream tracking-tight">
          {value}
        </div>
        {subtitle && (
          <p className="text-xs text-storm-600 dark:text-coastal-sky/75 mt-1">{subtitle}</p>
        )}
      </div>

      {trend && (
        <div className="pt-2 border-t border-coastal-sky/40 dark:border-storm-700/60 mt-2 flex items-center gap-1.5 text-xs">
          <span className={trend.positive ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-[#A84D30] dark:text-coastal-peach font-bold'}>
            {trend.positive ? '↑' : '↓'} {trend.text}
          </span>
        </div>
      )}
    </div>
  )
}

export default StatCard
