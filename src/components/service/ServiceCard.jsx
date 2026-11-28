import { Wrench, Calendar, Gauge, DollarSign, FileText, Edit2, Trash2 } from 'lucide-react'
import { formatCurrency, formatDistance, formatDate } from '../../lib/formatters'
import Badge from '../ui/Badge'

const ServiceCard = ({ record, onEdit, onDelete }) => {
  return (
    <div className="card card-hover flex flex-col justify-between p-4">
      <div>
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-electric-500/15 border border-electric-500/30 text-electric-400">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">{record.serviceType}</h4>
              <p className="text-xs text-slate-400">{record.workshop || 'Service Workshop'}</p>
            </div>
          </div>
          <span className="text-sm font-extrabold text-emerald-400">
            {formatCurrency(record.cost || 0)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 my-3 p-2.5 bg-navy-900/60 rounded-xl border border-navy-700/60 text-xs">
          <div>
            <span className="text-slate-500 block text-[10px] uppercase font-semibold">Service Date</span>
            <span className="font-semibold text-slate-200">{formatDate(record.serviceDate)}</span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] uppercase font-semibold">Odometer at Service</span>
            <span className="font-semibold text-slate-200 font-mono">{formatDistance(record.odometer)}</span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] uppercase font-semibold">Next Due At</span>
            <span className="font-semibold text-electric-400 font-mono">{formatDistance(record.nextServiceOdometer)}</span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] uppercase font-semibold">Interval</span>
            <span className="font-semibold text-slate-200">{formatDistance(record.serviceIntervalKm)}</span>
          </div>
        </div>

        {record.notes && (
          <p className="text-xs text-slate-400 bg-navy-900/40 p-2 rounded-lg border border-navy-800 italic mb-2">
            "{record.notes}"
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-navy-700/60 text-xs">
        {record.invoiceURL ? (
          <a
            href={record.invoiceURL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-electric-400 hover:underline inline-flex items-center gap-1 font-medium"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>View Invoice</span>
          </a>
        ) : (
          <span className="text-slate-600">No invoice attached</span>
        )}

        <div className="flex items-center gap-1">
          <button
            onClick={() => onEdit(record)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-700"
            title="Edit"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(record)}
            className="p-1.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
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
