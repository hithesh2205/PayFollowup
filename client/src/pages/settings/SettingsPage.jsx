import { Settings } from 'lucide-react';

export default function SettingsPage() {
  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Settings</h2>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
        <div className="rounded-full bg-gray-100 p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
          <Settings size={28} className="text-gray-400" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Settings</h3>
        <p className="text-sm text-gray-500">Coming in Phase 5 — Profile, preferences, and reminder settings</p>
      </div>
    </div>
  );
}
