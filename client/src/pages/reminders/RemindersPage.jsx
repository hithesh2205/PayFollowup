import { Bell } from 'lucide-react';

export default function RemindersPage() {
  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Reminders</h2>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
        <div className="rounded-full bg-orange-50 p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
          <Bell size={28} className="text-orange-400" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Reminder Engine</h3>
        <p className="text-sm text-gray-500">Coming in Phase 3 — Automated payment reminders</p>
      </div>
    </div>
  );
}
