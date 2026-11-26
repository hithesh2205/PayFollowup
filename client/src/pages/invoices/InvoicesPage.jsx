import { FileText } from 'lucide-react';

export default function InvoicesPage() {
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Invoices</h2>
      </div>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
        <div className="rounded-full bg-primary-50 p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
          <FileText size={28} className="text-primary-400" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Invoice Management</h3>
        <p className="text-sm text-gray-500">Coming in Phase 2 — Create and manage invoices</p>
      </div>
    </div>
  );
}
