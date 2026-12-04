import { useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { VOUCHER_TYPES } from '../../utils/tally';

const tabs = [
  { to: '/tally', label: 'Gateway', end: true },
  { to: '/tally/vouchers', label: 'Vouchers' },
  { to: '/tally/ledgers', label: 'Ledgers' },
  { to: '/tally/stock', label: 'Stock Items' },
  { to: '/tally/reports', label: 'Reports' },
];

const keyToType = Object.fromEntries(Object.entries(VOUCHER_TYPES).map(([type, meta]) => [meta.key, type]));

export default function TallyLayout() {
  const navigate = useNavigate();

  // Tally-style voucher keys: F4 Contra, F5 Payment, F6 Receipt, F7 Journal, F8 Sales, F9 Purchase.
  useEffect(() => {
    function onKey(e) {
      const type = keyToType[e.key];
      if (!type || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      navigate(`/tally/vouchers?new=${type}`);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  const tabClass = ({ isActive }) =>
    `px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
      isActive ? 'bg-primary-500 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
    }`;

  return (
    <div>
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Tally</h2>
          <p className="text-sm text-gray-500">
            Accounts, GST invoices, stock and reports. Sales invoices you track here get automatic payment reminders.
          </p>
        </div>
        <div className="hidden xl:flex flex-wrap gap-1.5 text-[11px] text-gray-500">
          {Object.entries(VOUCHER_TYPES).map(([type, meta]) => (
            <button
              key={type}
              onClick={() => navigate(`/tally/vouchers?new=${type}`)}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 hover:border-primary-300 hover:text-primary-700"
            >
              <span className="font-semibold text-gray-700">{meta.key}</span> {meta.label}
            </button>
          ))}
        </div>
      </div>

      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl bg-white p-1.5 shadow-sm border border-gray-100">
        {tabs.map(tab => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={tabClass}>{tab.label}</NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  );
}
