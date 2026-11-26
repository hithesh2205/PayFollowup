import { CreditCard } from 'lucide-react';

export default function PaymentsPage() {
  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Payments</h2>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
        <div className="rounded-full bg-green-50 p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
          <CreditCard size={28} className="text-green-400" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Payment Tracking</h3>
        <p className="text-sm text-gray-500">Coming in Phase 2 — Record and track payments</p>
      </div>
    </div>
  );
}
