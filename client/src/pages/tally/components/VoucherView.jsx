import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Edit2, IndianRupee, Printer, Trash2 } from 'lucide-react';
import api from '../../../services/api';
import Button from '../../../components/ui/Button';
import { useAuth } from '../../../context/AuthContext';
import { VOUCHER_TYPES, amountInWords, apiError, formatDate, money } from '../../../utils/tally';
import Modal, { ErrorBanner, Spinner } from './Modal';

const TITLES = {
  SALES: 'Tax Invoice',
  PURCHASE: 'Purchase Invoice',
  RECEIPT: 'Receipt Voucher',
  PAYMENT: 'Payment Voucher',
  CONTRA: 'Contra Voucher',
  JOURNAL: 'Journal Voucher',
};

// The printable document. Used on screen and in the print-only copy.
function VoucherDocument({ voucher, party, businessName }) {
  const isInvoice = voucher.type === 'SALES' || voucher.type === 'PURCHASE';
  const cell = 'border border-gray-300 px-2 py-1.5';

  return (
    <div className="bg-white text-gray-900 text-sm">
      <div className="text-center border-b-2 border-gray-800 pb-3 mb-4">
        <p className="text-xs uppercase tracking-widest text-gray-500">{TITLES[voucher.type]}</p>
        <h1 className="text-2xl font-bold">{businessName}</h1>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <p className="text-xs uppercase text-gray-500">
            {voucher.type === 'SALES' ? 'Bill to' : voucher.type === 'PURCHASE' ? 'Supplier' : 'Party'}
          </p>
          <p className="font-semibold">{voucher.partyName || voucher.entries[0]?.ledgerName}</p>
          {party?.address && <p className="text-gray-600">{party.address}</p>}
          {party?.state && <p className="text-gray-600">State: {party.state}</p>}
          {party?.gstin && <p className="text-gray-600">GSTIN: {party.gstin}</p>}
        </div>
        <div className="text-right">
          <p><span className="text-gray-500">No.</span> <span className="font-semibold">{voucher.number}</span></p>
          <p><span className="text-gray-500">Date</span> {formatDate(voucher.date)}</p>
          {voucher.dueDate && <p><span className="text-gray-500">Due</span> {formatDate(voucher.dueDate)}</p>}
        </div>
      </div>

      {isInvoice ? (
        <table className="w-full border-collapse mb-4">
          <thead className="bg-gray-50 text-xs">
            <tr>
              <th className={`${cell} text-left`}>#</th>
              <th className={`${cell} text-left`}>Description</th>
              <th className={`${cell} text-left`}>HSN/SAC</th>
              <th className={`${cell} text-right`}>Qty</th>
              <th className={`${cell} text-right`}>Rate</th>
              <th className={`${cell} text-right`}>GST</th>
              <th className={`${cell} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {voucher.items.map((i, idx) => (
              <tr key={idx}>
                <td className={cell}>{idx + 1}</td>
                <td className={cell}>{i.name}</td>
                <td className={cell}>{i.hsn}</td>
                <td className={`${cell} text-right`}>{i.qty} {i.unit}</td>
                <td className={`${cell} text-right`}>{money(i.rate)}</td>
                <td className={`${cell} text-right`}>{i.gstRate}%</td>
                <td className={`${cell} text-right`}>{money(i.amount)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={6} className={`${cell} text-right`}>Taxable value</td>
              <td className={`${cell} text-right`}>{money(voucher.subtotal)}</td>
            </tr>
            {voucher.cgst > 0 && (
              <tr><td colSpan={6} className={`${cell} text-right`}>CGST</td><td className={`${cell} text-right`}>{money(voucher.cgst)}</td></tr>
            )}
            {voucher.sgst > 0 && (
              <tr><td colSpan={6} className={`${cell} text-right`}>SGST</td><td className={`${cell} text-right`}>{money(voucher.sgst)}</td></tr>
            )}
            {voucher.igst > 0 && (
              <tr><td colSpan={6} className={`${cell} text-right`}>IGST</td><td className={`${cell} text-right`}>{money(voucher.igst)}</td></tr>
            )}
            <tr className="font-bold">
              <td colSpan={6} className={`${cell} text-right`}>Total</td>
              <td className={`${cell} text-right`}>{money(voucher.total)}</td>
            </tr>
          </tbody>
        </table>
      ) : (
        <table className="w-full border-collapse mb-4">
          <thead className="bg-gray-50 text-xs">
            <tr>
              <th className={`${cell} text-left`}>Particulars</th>
              <th className={`${cell} text-right`}>Debit</th>
              <th className={`${cell} text-right`}>Credit</th>
            </tr>
          </thead>
          <tbody>
            {voucher.entries.map((e, idx) => (
              <tr key={idx}>
                <td className={cell}>{e.side === 'Cr' ? 'To ' : ''}{e.ledgerName}</td>
                <td className={`${cell} text-right`}>{e.side === 'Dr' ? money(e.amount) : ''}</td>
                <td className={`${cell} text-right`}>{e.side === 'Cr' ? money(e.amount) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="mb-2"><span className="text-gray-500">Amount in words:</span> {amountInWords(voucher.total)}</p>
      {voucher.narration && <p className="text-gray-600"><span className="text-gray-500">Narration:</span> {voucher.narration}</p>}

      <div className="mt-12 flex justify-end">
        <div className="text-center">
          <div className="w-48 border-t border-gray-400 pt-1 text-xs text-gray-500">Authorised Signatory</div>
          <p className="text-xs text-gray-500">for {businessName}</p>
        </div>
      </div>
    </div>
  );
}

export default function VoucherView({ voucherId, onClose, onEdit, onDeleted, onRecordReceipt }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api.get(`/tally/vouchers/${voucherId}`)
      .then(res => setData(res.data))
      .catch(err => setError(apiError(err, 'Could not load the voucher')));
  }, [voucherId]);

  async function handleDelete() {
    if (!window.confirm(`Delete ${data.voucher.number}? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      await api.delete(`/tally/vouchers/${voucherId}`);
      onDeleted();
    } catch (err) {
      setError(apiError(err, 'Could not delete the voucher'));
      setDeleting(false);
    }
  }

  const voucher = data?.voucher;
  const businessName = user?.businessName || user?.fullName || 'My Business';

  return (
    <Modal
      title={voucher ? `${VOUCHER_TYPES[voucher.type].label} · ${voucher.number}` : 'Voucher'}
      onClose={onClose}
      size="xl"
      footer={voucher && (
        <>
          <Button variant="ghost" onClick={handleDelete} loading={deleting} className="mr-auto text-red-600">
            <Trash2 size={15} /> Delete
          </Button>
          <Button variant="outline" onClick={() => onEdit(voucher)}><Edit2 size={15} /> Alter</Button>
          <Button variant="outline" onClick={() => window.print()}><Printer size={15} /> Print</Button>
          {voucher.payment && !voucher.payment.paid && (
            <Button onClick={() => onRecordReceipt(voucher)}><IndianRupee size={15} /> Record receipt</Button>
          )}
        </>
      )}
    >
      <div className="p-5 space-y-4">
        <ErrorBanner message={error} />
        {!data && !error && <Spinner />}
        {voucher && (
          <>
            {voucher.payment && (
              <div className={`flex items-center gap-3 rounded-lg p-3 text-sm ${voucher.payment.paid ? 'bg-green-50 text-green-800' : 'bg-primary-50 text-primary-900'}`}>
                <BellRing size={16} />
                {voucher.payment.paid
                  ? 'Fully paid. Reminders have stopped.'
                  : `Reminders active on the Dashboard · ${money(voucher.payment.amountPaid)} received, ${money(voucher.payment.balance)} pending.`}
              </div>
            )}
            <div className="rounded-lg border border-gray-200 p-6">
              <VoucherDocument voucher={voucher} party={data.party} businessName={businessName} />
            </div>
            {data.receipts.length > 0 && (
              <div className="text-sm">
                <p className="font-medium text-gray-900 mb-1">Receipts against this invoice</p>
                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                  {data.receipts.map(r => (
                    <li key={r.id} className="flex justify-between px-3 py-2">
                      <span className="text-gray-600">{r.number} · {formatDate(r.date)}</span>
                      <span className="font-medium">{money(r.total)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {createPortal(
              <div className="print-only">
                <VoucherDocument voucher={voucher} party={data.party} businessName={businessName} />
              </div>,
              document.body,
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
