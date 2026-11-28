const StatCard = ({
  icon: Icon,
  label,
  value,
  subtitle = null,
  trend = null,
  color = 'electric',
}) => {
  const colorMap = {
    electric: 'bg-electric-500/10 text-electric-600 dark:text-electric-400 border-electric-400/30',
    emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
    purple: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30',
    red: 'bg-fuel-500/10 text-fuel-500 border-fuel-500/30',
  }

  return (
    <div className="card card-hover flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3 mb-2">
        <span className="text-xs font-bold uppercase tracking-wider text-storm-500 dark:text-slate-400">
          {label}
        </span>
        {Icon && (
          <div className={`p-2 rounded-xl border ${colorMap[color] || colorMap.electric}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="my-1">
        <div className="text-2xl lg:text-3xl font-black text-storm-900 dark:text-white tracking-tight">
          {value}
        </div>
        {subtitle && (
          <p className="text-xs text-storm-500 dark:text-slate-400 mt-1">{subtitle}</p>
        )}
      </div>

      {trend && (
        <div className="pt-2 border-t border-storm-200 dark:border-storm-700/60 mt-2 flex items-center gap-1.5 text-xs">
          <span className={trend.positive ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
            {trend.positive ? '↑' : '↓'} {trend.text}
          </span>
        </div>
      )}
    </div>
  )
}

export default StatCard
