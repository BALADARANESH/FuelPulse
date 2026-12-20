const StatCard = ({
  icon: Icon,
  label,
  value,
  subtitle = null,
  trend = null,
  color = 'electric',
}) => {
  const colorMap = {
    electric: 'bg-coastal-sky/35 text-[#225073] dark:bg-coastal-blue/20 dark:text-coastal-sky border-coastal-sky',
    emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/40',
    amber: 'bg-coastal-peach/45 text-[#7A321A] dark:bg-coastal-peach/20 dark:text-coastal-peach border-coastal-peach',
    purple: 'bg-[#E2E9DA] text-[#354F38] dark:bg-[#2E2A3E] dark:text-coastal-sky border-[#C4D3B6] dark:border-[#47415F]',
    red: 'bg-fuel-500/15 text-fuel-600 dark:text-fuel-400 border-fuel-500/35',
  }

  return (
    <div className="h-full">
      <div className="card card-hover h-full flex flex-col justify-between p-3.5 sm:p-4 lg:p-5">
        <div className="flex items-start justify-between gap-2 mb-2">
          <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#486B8A] dark:text-coastal-sky/80 leading-tight">
            {label}
          </span>
          {Icon && (
            <div className={`icon-3d p-2 sm:p-2.5 rounded-xl border flex-shrink-0 ${colorMap[color] || colorMap.electric}`}>
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          )}
        </div>

        <div className="my-0.5 sm:my-1">
          <div className="text-lg sm:text-2xl lg:text-3xl font-black text-[#1E293B] dark:text-coastal-cream tracking-tight truncate">
            {value}
          </div>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-[#486B8A] dark:text-coastal-sky/75 mt-1 truncate">{subtitle}</p>
          )}
        </div>

        {trend && (
          <div className="pt-2 border-t border-[#E6DFCF] dark:border-[#3A3650] mt-2 flex items-center gap-1.5 text-xs">
            <span className={trend.positive ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-[#8A3B22] dark:text-coastal-peach font-bold'}>
              {trend.positive ? '↑' : '↓'} {trend.text}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export default StatCard
