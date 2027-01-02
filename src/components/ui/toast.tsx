import React, { createContext, useContext, useState, useCallback } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { dur, ease, softSpring } from '../../lib/motion'
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react'

export type ToastType = 'success' | 'error' | 'info'

export interface Toast {
  id: string
  type: ToastType
  title: string
  description?: string
  duration?: number
}

interface ToastContextType {
  toasts: Toast[]
  addToast: (toast: Omit<Toast, 'id'>) => void
  removeToast: (id: string) => void
}

const ToastContext = createContext<ToastContextType | undefined>(undefined)

export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([])

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).substr(2, 9)
    const newToast = { ...toast, id }
    
    setToasts(prev => [...prev, newToast])
    
    // Auto remove after duration (default 5 seconds)
    setTimeout(() => {
      removeToast(id)
    }, toast.duration || 5000)
  }, [])

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(toast => toast.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      {children}
      <ToastContainer />
    </ToastContext.Provider>
  )
}

const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToast()

  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto z-[60] flex flex-col items-end gap-2 pointer-events-none">
      {/* Each message slides in from the side and out again; the ones left close up
          the gap smoothly instead of jumping */}
      <AnimatePresence initial={false}>
        {toasts.map(toast => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, x: 24, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1, transition: softSpring }}
            exit={{ opacity: 0, x: 24, transition: { duration: dur.fast, ease } }}
            className="w-full max-w-sm pointer-events-auto"
          >
            <ToastItem toast={toast} onRemove={removeToast} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

const TOAST_LOOK: Record<ToastType, { icon: typeof Info; tint: string }> = {
  success: { icon: CheckCircle, tint: 'bg-green-50 text-green-600' },
  error: { icon: AlertCircle, tint: 'bg-red-50 text-red-600' },
  info: { icon: Info, tint: 'bg-blue-50 text-blue-600' }
}

/** A plain white surface like every other floating thing in the app: no border,
    with the kind of message shown by its icon alone */
const ToastItem: React.FC<{ toast: Toast; onRemove: (id: string) => void }> = ({ toast, onRemove }) => {
  const { icon: Icon, tint } = TOAST_LOOK[toast.type]

  return (
    <div role={toast.type === 'error' ? 'alert' : 'status'} className="bg-white rounded-card p-4 shadow-float">
      <div className="flex items-start gap-3">
        <span className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${tint}`} aria-hidden="true">
          <Icon size={18} />
        </span>
        <div className="flex-1 min-w-0 pt-1">
          <p className="text-sm font-semibold text-ink">{toast.title}</p>
          {toast.description && (
            <p className="text-sm text-gray-600 mt-1">{toast.description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onRemove(toast.id)}
          aria-label="Dismiss"
          className="shrink-0 -m-1 p-2 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
