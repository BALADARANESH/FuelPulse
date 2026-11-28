const Badge = ({ variant = 'blue', children, className = '' }) => {
  const variants = {
    green: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    yellow: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
    red: 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30',
    blue: 'bg-electric-500/15 text-electric-700 dark:text-electric-400 border-electric-500/30',
    slate: 'bg-storm-200/60 dark:bg-slate-700/50 text-storm-800 dark:text-slate-300 border-storm-300 dark:border-slate-600',
    purple: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        variants[variant] || variants.blue
      } ${className}`}
    >
      {children}
    </span>
  )
}

export default Badge
