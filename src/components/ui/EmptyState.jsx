const EmptyState = ({
  icon: Icon,
  title = 'No records found',
  description = 'Get started by creating your first record.',
  action = null,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 lg:p-12 text-center rounded-2xl border border-dashed border-storm-300 dark:border-storm-700 bg-storm-100/50 dark:bg-storm-900/40">
      {Icon && (
        <div className="w-14 h-14 rounded-2xl bg-white dark:bg-storm-800 border border-storm-200 dark:border-storm-600/50 flex items-center justify-center text-electric-500 dark:text-electric-400 mb-4 shadow-md">
          <Icon className="w-7 h-7" />
        </div>
      )}
      <h3 className="text-base font-bold text-storm-900 dark:text-white mb-1">{title}</h3>
      <p className="text-xs text-storm-500 dark:text-slate-400 max-w-sm mb-6 leading-relaxed">{description}</p>
      {action && <div>{action}</div>}
    </div>
  )
}

export default EmptyState
