import { Wrench, FileText, Edit2, Trash2 } from 'lucide-react'
import { formatCurrency, formatDistance, formatDate } from '../../lib/formatters'

const ServiceCard = ({ record, onEdit, onDelete }) => {
  return (
    <div className="card card-hover flex flex-col justify-between p-4">
      <div>
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-2.5">
            <div className="icon-3d p-2 rounded-xl bg-coastal-sky/30 dark:bg-coastal-blue/15 border border-coastal-sky dark:border-coastal-blue/30 text-coastal-blue dark:text-coastal-sky">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">{record.serviceType}</h4>
              <p className="text-xs text-[#486B8A] dark:text-coastal-sky">{record.workshop || 'Service Workshop'}</p>
            </div>
          </div>
          <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(record.cost || 0)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 my-3 p-2.5 bg-[#FAF7EE] dark:bg-[#1A1726]/70 rounded-xl border border-[#DFD7C4] dark:border-[#3A3650] text-xs">
          <div>
            <span className="text-[#486B8A] dark:text-coastal-sky/75 block text-[10px] uppercase font-semibold">Service Date</span>
            <span className="font-semibold text-[#1E293B] dark:text-coastal-cream">{formatDate(record.serviceDate)}</span>
          </div>
          <div>
            <span className="text-[#486B8A] dark:text-coastal-sky/75 block text-[10px] uppercase font-semibold">Odometer at Service</span>
            <span className="font-semibold text-[#1E293B] dark:text-coastal-cream font-mono">{formatDistance(record.odometer)}</span>
          </div>
          <div>
            <span className="text-[#486B8A] dark:text-coastal-sky/75 block text-[10px] uppercase font-semibold">Next Due At</span>
            <span className="font-semibold text-coastal-blue dark:text-coastal-peach font-mono">{formatDistance(record.nextServiceOdometer)}</span>
          </div>
          <div>
            <span className="text-[#486B8A] dark:text-coastal-sky/75 block text-[10px] uppercase font-semibold">Interval</span>
            <span className="font-semibold text-[#1E293B] dark:text-coastal-cream">{formatDistance(record.serviceIntervalKm)}</span>
          </div>
        </div>

        {record.notes && (
          <p className="text-xs text-[#486B8A] dark:text-coastal-sky bg-[#FAF7EE] dark:bg-[#1A1726]/50 p-2 rounded-lg border border-[#E6DFCF] dark:border-[#3A3650] italic mb-2">
            &ldquo;{record.notes}&rdquo;
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-[#E6DFCF] dark:border-[#3A3650] text-xs">
        {record.invoiceURL ? (
          <a
            href={record.invoiceURL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-coastal-blue dark:text-coastal-sky hover:underline inline-flex items-center gap-1 font-medium"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>View Invoice</span>
          </a>
        ) : (
          <span className="text-[#486B8A]/60 dark:text-slate-500">No invoice attached</span>
        )}

        <div className="flex items-center gap-1">
          <button
            onClick={() => onEdit(record)}
            className="p-1.5 rounded-lg text-[#486B8A] dark:text-coastal-sky hover:bg-coastal-sky/20 dark:hover:bg-[#2E2A3E]"
            title="Edit"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(record)}
            className="p-1.5 rounded-lg text-fuel-500 hover:bg-fuel-500/10"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default ServiceCard
