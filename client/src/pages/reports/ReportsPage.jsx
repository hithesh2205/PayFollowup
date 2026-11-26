import { BarChart3 } from 'lucide-react';

export default function ReportsPage() {
  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Reports</h2>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
        <div className="rounded-full bg-blue-50 p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
          <BarChart3 size={28} className="text-blue-400" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Reports & Analytics</h3>
        <p className="text-sm text-gray-500">Coming in Phase 5 — Financial reports and analytics</p>
      </div>
    </div>
  );
}
