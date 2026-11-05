import { useState, useEffect } from 'react'
import api from '../lib/api'
import { useToast } from '../contexts/ToastContext'
import Icon from '../components/Icon'
import DriverAvatar from '../components/DriverAvatar'
import StatusBadge from '../components/StatusBadge'
import WhatsAppLink from '../components/WhatsAppLink'
import { getProfileImageUrl } from '../lib/profileImage'
import EmergencyContactsSection from '../components/EmergencyContactsSection'

const REQUIRED_DOC_CONFIG = [
  {
    key: 'license', title: 'Driving License', icon: 'badge', mark: 'DL', tone: 'sky',
    subtitle: 'Union of India • Transport Dept',
    getFields: (driver) => [['Name', driver.name], ['License number', driver.drivingLicenceNumber], ['Date of birth', driver.dob], ['Gender', driver.gender]],
  },
  {
    key: 'aadhaar', title: 'Aadhaar Card', icon: 'credit_card', mark: 'UID', tone: 'saffron',
    subtitle: 'UIDAI • Govt of India',
    getFields: (driver) => [['Name', driver.name], ['Aadhaar number', driver.aadhaarNumber], ['Date of birth', driver.dob], ['Gender', driver.gender]],
  },
  {
    key: 'rc_book', title: 'RC Book', icon: 'description', mark: 'RC', tone: 'indigo',
    subtitle: 'Form 23 • Certificate of Reg',
    getFields: (driver) => [['Registered owner', driver.name], ['Registration number', driver.rcNumber]],
  },
  {
    key: 'pan_card', title: 'PAN Card', icon: 'credit_card', mark: 'PAN', tone: 'violet',
    subtitle: 'Income Tax Dept • Govt of India',
    getFields: (driver) => [['Name', driver.name], ['PAN number', driver.panNumber], ['Date of birth', driver.dob]],
  },
]

function formatDocDisplayNumber(label, val) {
  if (!val || val === '—') return '—';
  const str = String(val).trim();
  if (/aadhaar/i.test(label) && /^\d{12}$/.test(str)) {
    return `${str.slice(0, 4)} ${str.slice(4, 8)} ${str.slice(8, 12)}`;
  }
  return str;
}

const CARD_TONES = {
  sky: { card: 'border-sky-200 bg-gradient-to-br from-sky-50 via-white to-cyan-50 dark:border-sky-900/70 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/60', bar: 'bg-sky-600', ink: 'text-sky-800 dark:text-sky-200', icon: 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200', mark: 'bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200' },
  saffron: { card: 'border-amber-200 bg-gradient-to-br from-amber-50 via-white to-emerald-50 dark:border-amber-900/60 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/50', bar: 'bg-gradient-to-r from-orange-500 via-white to-emerald-600', ink: 'text-amber-900 dark:text-amber-100', icon: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200', mark: 'bg-amber-100 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200' },
  indigo: { card: 'border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-slate-100 dark:border-indigo-900/70 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/60', bar: 'bg-indigo-600', ink: 'text-indigo-900 dark:text-indigo-200', icon: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200', mark: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200' },
  violet: { card: 'border-violet-200 bg-gradient-to-br from-violet-50 via-white to-blue-50 dark:border-violet-900/70 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/60', bar: 'bg-violet-600', ink: 'text-violet-900 dark:text-violet-200', icon: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-200', mark: 'bg-violet-100 text-violet-800 dark:bg-violet-900/70 dark:text-violet-200' },
  emerald: { card: 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:border-emerald-900/70 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/60', bar: 'bg-emerald-600', ink: 'text-emerald-900 dark:text-emerald-200', icon: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200', mark: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200' },
  orange: { card: 'border-orange-200 bg-gradient-to-br from-orange-50 via-white to-amber-50 dark:border-orange-900/70 dark:from-slate-900 dark:via-slate-900 dark:to-orange-950/60', bar: 'bg-orange-600', ink: 'text-orange-900 dark:text-orange-200', icon: 'bg-orange-100 text-orange-700 dark:bg-orange-900/60 dark:text-orange-200', mark: 'bg-orange-100 text-orange-800 dark:bg-orange-900/70 dark:text-orange-200' },
}

export default function DriverProfileDrawer({
  open,
  driver,
  setDrawerOpen,
  setEmailModal,
  handleActivate,
  openSuspendDialog,
  onDriverUpdated,
}) {
  if (!open || !driver) return null

  const { showSuccess, showError } = useToast()
  const [currentDriver, setCurrentDriver] = useState(driver)
  const [bankModalOpen, setBankModalOpen] = useState(false)
  const [bankSubmitting, setBankSubmitting] = useState(false)
  const [bankStatusUpdating, setBankStatusUpdating] = useState(false)
  const [bankFormData, setBankFormData] = useState({
    accountHolderName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    ifscCode: '',
    bankName: '',
    branchName: '',
    accountType: 'savings',
    verificationStatus: 'verified',
  })

  useEffect(() => {
    setCurrentDriver(driver)
  }, [driver])

  const selectedDriver = currentDriver || driver
  const bankAccountDetails = selectedDriver.bankAccount || selectedDriver.bankDetails || selectedDriver.payoutDetails || null
  const accountNumber = bankAccountDetails?.accountNumber || bankAccountDetails?.account_number || bankAccountDetails?.accountNo || null
  const maskedAccountNumber = bankAccountDetails?.accountNumberMasked || (accountNumber ? '•••• ' + String(accountNumber).slice(-4) : null)

  const handleVerifyBankStatus = async (newStatus) => {
    if (!selectedDriver?.id) return
    setBankStatusUpdating(true)
    try {
      const res = await api.patch(`/drivers/${selectedDriver.id}/bank-account/status`, { status: newStatus })
      if (res.data?.success) {
        showSuccess(`Bank account ${newStatus === 'verified' ? 'verified' : 'rejected'} successfully`)
        const updated = {
          ...selectedDriver,
          bankAccount: res.data.data,
        }
        setCurrentDriver(updated)
        if (onDriverUpdated) onDriverUpdated(updated)
      }
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update bank account status')
    } finally {
      setBankStatusUpdating(false)
    }
  }

  const openBankForm = () => {
    const b = bankAccountDetails || {}
    setBankFormData({
      accountHolderName: b.accountHolderName || selectedDriver?.name || '',
      accountNumber: '',
      confirmAccountNumber: '',
      ifscCode: b.ifscCode || b.ifsc || '',
      bankName: b.bankName || '',
      branchName: b.branchName || '',
      accountType: b.accountType || 'savings',
      verificationStatus: 'verified',
    })
    setBankModalOpen(true)
  }

  const handleSaveBankForm = async (e) => {
    e.preventDefault()
    if (!bankFormData.accountHolderName?.trim()) {
      showError('Account holder name is required')
      return
    }
    if (!bankFormData.accountNumber?.trim()) {
      showError('Account number is required')
      return
    }
    if (bankFormData.accountNumber !== bankFormData.confirmAccountNumber) {
      showError('Account numbers do not match')
      return
    }
    const cleanIfsc = bankFormData.ifscCode?.trim().toUpperCase()
    if (!cleanIfsc || cleanIfsc.length !== 11) {
      showError('Please enter a valid 11-character IFSC code')
      return
    }
    setBankSubmitting(true)
    try {
      const res = await api.put(`/drivers/${selectedDriver.id}/bank-account`, {
        accountHolderName: bankFormData.accountHolderName.trim(),
        accountNumber: bankFormData.accountNumber.trim(),
        ifscCode: cleanIfsc,
        bankName: bankFormData.bankName.trim() || undefined,
        branchName: bankFormData.branchName.trim() || undefined,
        accountType: bankFormData.accountType,
        verificationStatus: bankFormData.verificationStatus,
      })
      if (res.data?.success) {
        showSuccess('Driver bank details saved successfully')
        setBankModalOpen(false)
        const updated = {
          ...selectedDriver,
          bankAccount: res.data.data,
        }
        setCurrentDriver(updated)
        if (onDriverUpdated) onDriverUpdated(updated)
      }
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to save bank account details')
    } finally {
      setBankSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm transition-opacity"
        onClick={() => setDrawerOpen(false)}
      />
      <div className="relative z-10 flex max-h-[min(90vh,900px)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant/70 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Icon name="female" size={20} className="text-primary" />
            <h3 className="text-base font-bold text-on-surface">Driver Profile</h3>
          </div>
          <button
            onClick={() => setDrawerOpen(false)}
            className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-7">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
          <div className="space-y-6">
          <div className="flex flex-col items-center text-center">
            <DriverAvatar driver={selectedDriver} size={80} className="mb-3" getImageUrl={getProfileImageUrl} />
            <h4 className="text-lg font-bold text-on-surface">{selectedDriver.name}</h4>
            <div className="mt-2.5">
              <StatusBadge status={selectedDriver.status} />
            </div>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <h5 className="font-bold text-secondary uppercase tracking-wider mb-2.5 text-[10px]">Contact Info</h5>
              <div className="space-y-2 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
                <div className="flex items-center justify-between">
                  <span className="text-secondary">Email:</span>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-on-surface">{selectedDriver.email || '—'}</span>
                    {selectedDriver.email && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmailModal({
                            open: true,
                            driver: selectedDriver,
                            recipientEmail: selectedDriver.email || '',
                            subject: 'Important Notice regarding your Torkk Partner Account',
                            message: `Dear ${selectedDriver.name},\n\nWe are writing to you regarding your Torkk driver partner account.\n\nBest regards,\nTorkk Partner Operations`,
                            loading: false,
                          })
                        }}
                        className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-primary/10 text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer inline-flex items-center gap-1"
                        title="Compose email to this driver"
                      >
                        <Icon name="mail" size={12} />
                        Send Mail
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-secondary">Phone:</span>
                  <div className="flex min-w-0 items-center justify-end gap-2">
                    <span className="truncate font-mono font-medium text-on-surface">{selectedDriver.phone || '—'}</span>
                    <WhatsAppLink phone={selectedDriver.phone} recipientName={selectedDriver.name || 'driver'} />
                  </div>
                </div>
                <div className="flex justify-between"><span className="text-secondary">Gender:</span><span className="capitalize font-medium text-on-surface">{selectedDriver.gender || '—'}</span></div>
              </div>
            </div>

            {selectedDriver.vehicle && (
              <div>
                <h5 className="font-bold text-secondary uppercase tracking-wider mb-2.5 text-[10px]">Assigned Vehicle</h5>
                <div className="space-y-2 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
                  <div className="flex justify-between"><span className="text-secondary">Model:</span><span className="font-medium text-on-surface">{selectedDriver.vehicle.make} {selectedDriver.vehicle.model}</span></div>
                  <div className="flex justify-between"><span className="text-secondary">Plate:</span><span className="font-mono font-bold text-on-surface">{selectedDriver.vehicle.plateNumber || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-secondary">Type:</span><span className="capitalize font-medium text-on-surface">{selectedDriver.vehicle.vehicleType || '—'}</span></div>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h5 className="font-bold text-secondary uppercase tracking-wider text-[10px]">Verification & Documents</h5>
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  selectedDriver.isVerified
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}>
                  <Icon name={selectedDriver.isVerified ? 'verified' : 'pending_actions'} size={13} />
                  {selectedDriver.isVerified ? 'Verified Partner' : 'Pending Verification'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {REQUIRED_DOC_CONFIG.map((cfg) => {
                  const fields = cfg.getFields(selectedDriver).map(([label, value]) => [label, value || '—']);
                  const nameField = fields.find(([label]) => ['name', 'registered owner'].includes(label.toLowerCase()));
                  const numberField = fields.find(([label]) => /number/i.test(label));
                  const detailFields = fields.filter(([label]) => label !== nameField?.[0] && label !== numberField?.[0]);
                  const tone = CARD_TONES[cfg.tone];

                  return (
                    <div key={cfg.key} className={`relative flex min-h-[190px] flex-col overflow-hidden rounded-2xl border shadow-sm transition-shadow hover:shadow-md ${tone.card}`}>
                      <div className={`h-1.5 shrink-0 ${tone.bar}`} />
                      <div className="relative flex flex-1 flex-col p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}>
                              <Icon name={cfg.icon} size={17} />
                            </div>
                            <div className="min-w-0">
                              <p className={`truncate text-[9px] font-bold uppercase tracking-[0.16em] ${tone.ink}`}>{cfg.subtitle || 'Driver Document'}</p>
                              <h6 className="truncate text-xs font-extrabold text-on-surface">{cfg.title}</h6>
                            </div>
                          </div>
                          <span className={`rounded-md px-2 py-1 text-[9px] font-black tracking-wider ${tone.mark}`}>{cfg.mark}</span>
                        </div>

                        <div className="my-3 h-px bg-slate-900/10 dark:bg-white/10" />

                        <div className="flex flex-1 items-start gap-3">
                          <div className="min-w-0 flex-1">
                            {nameField && <div className="mb-2"><p className="text-[9px] font-semibold uppercase tracking-wide text-secondary">{nameField[0]}</p><p className="mt-0.5 break-words text-sm font-extrabold leading-tight text-on-surface">{nameField[1]}</p></div>}
                            {numberField && <div className="mb-2"><p className="text-[9px] font-semibold uppercase tracking-wide text-secondary">{numberField[0]}</p><p className={`mt-0.5 break-all font-mono text-[13px] font-extrabold tracking-[0.1em] ${tone.ink}`}>{formatDocDisplayNumber(numberField[0], numberField[1])}</p></div>}
                            {detailFields.length > 0 && <dl className="grid grid-cols-2 gap-x-3 gap-y-2">{detailFields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[9px] font-semibold uppercase tracking-wide text-secondary">{label}</dt><dd className="mt-0.5 break-words text-[10px] font-semibold leading-snug text-on-surface">{value}</dd></div>)}</dl>}
                            {!nameField && !numberField && detailFields.length === 0 && <div className="flex min-h-[44px] items-center"><Icon name={cfg.icon} size={30} className={`${tone.ink} opacity-20`} /></div>}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-900/10 pt-2 dark:border-white/10">
                          <span className="text-[8px] font-semibold uppercase tracking-[0.14em] text-secondary">Torkk • Secure record</span>
                          <Icon name="verified_user" size={13} className={tone.ink} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {selectedDriver.vehicle && (
              <div>
                <div className="mb-2.5 flex items-center gap-2">
                  <Icon name="directions_car" size={14} className="text-secondary" />
                  <h5 className="font-bold text-secondary uppercase tracking-wider text-[10px]">Vehicle Documents</h5>
                </div>
                {(() => {
                  const vehicle = selectedDriver.vehicle;
                  const tone = CARD_TONES.emerald;
                  const expiryDate = vehicle.insuranceExpiryDate
                    ? String(vehicle.insuranceExpiryDate).slice(0, 10)
                    : null;
                  return (
                    <div className={`relative flex min-h-[190px] max-w-xl flex-col overflow-hidden rounded-2xl border shadow-sm transition-shadow hover:shadow-md ${tone.card}`}>
                      <div className={`h-1.5 shrink-0 ${tone.bar}`} />
                      <div className="flex flex-1 flex-col p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}>
                              <Icon name="verified_user" size={17} />
                            </div>
                            <div className="min-w-0">
                              <p className={`truncate text-[9px] font-bold uppercase tracking-[0.16em] ${tone.ink}`}>Vehicle Document</p>
                              <h6 className="truncate text-xs font-extrabold text-on-surface">Vehicle Insurance</h6>
                            </div>
                          </div>
                          <span className={`rounded-md px-2 py-1 text-[9px] font-black tracking-wider ${tone.mark}`}>INSURANCE</span>
                        </div>
                        <div className="my-3 h-px bg-slate-900/10 dark:bg-white/10" />
                        <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3">
                          <div className="col-span-2 min-w-0">
                            <dt className="text-[9px] font-semibold uppercase tracking-wide text-secondary">Vehicle</dt>
                            <dd className="mt-0.5 break-words text-sm font-extrabold leading-tight text-on-surface">{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || '—'}</dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-[9px] font-semibold uppercase tracking-wide text-secondary">Registration</dt>
                            <dd className={`mt-0.5 break-all font-mono text-[12px] font-bold tracking-[0.08em] ${tone.ink}`}>{vehicle.plateNumber || '—'}</dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-[9px] font-semibold uppercase tracking-wide text-secondary">Insurer</dt>
                            <dd className="mt-0.5 break-words text-[10px] font-semibold leading-snug text-on-surface">{vehicle.insuranceProvider || '—'}</dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-[9px] font-semibold uppercase tracking-wide text-secondary">Policy number</dt>
                            <dd className="mt-0.5 break-all font-mono text-[10px] font-semibold leading-snug text-on-surface">{vehicle.insurancePolicyNumber || '—'}</dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-[9px] font-semibold uppercase tracking-wide text-secondary">Expires</dt>
                            <dd className="mt-0.5 text-[10px] font-semibold leading-snug text-on-surface">{expiryDate || '—'}</dd>
                          </div>
                        </dl>
                        <div className="mt-3 flex items-center justify-between border-t border-slate-900/10 pt-2 dark:border-white/10">
                          <span className="text-[8px] font-semibold uppercase tracking-[0.14em] text-secondary">Torkk • Vehicle record</span>
                          <Icon name="verified_user" size={13} className={tone.ink} />
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
          </div>

          <aside className="space-y-4">
            <EmergencyContactsSection personType="drivers" personId={selectedDriver.id} />
            <section className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-4">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon name="account_balance" size={18} className="text-primary" />
                  <h5 className="text-sm font-bold text-on-surface">Payout Details</h5>
                </div>
                <button
                  type="button"
                  onClick={openBankForm}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                >
                  <Icon name="edit" size={13} />
                  <span>{bankAccountDetails ? 'Edit Details' : 'Add Bank A/C'}</span>
                </button>
              </div>
              {bankAccountDetails ? (
                <>
                  <dl className="space-y-3 text-xs">
                  {[
                    ['Account holder', bankAccountDetails.accountHolderName || bankAccountDetails.account_holder_name || bankAccountDetails.holderName || bankAccountDetails.name],
                    ['Bank', bankAccountDetails.bankName || bankAccountDetails.bank_name],
                    ['Branch', bankAccountDetails.branchName || bankAccountDetails.branch_name],
                    ['Account number', maskedAccountNumber],
                    ['IFSC', bankAccountDetails.ifsc || bankAccountDetails.ifscCode || bankAccountDetails.ifsc_code],
                    ['Account type', bankAccountDetails.accountType || bankAccountDetails.account_type],
                    ['Verification', bankAccountDetails.verificationStatus || bankAccountDetails.status],
                    ['Submitted', bankAccountDetails.submittedAt ? new Date(bankAccountDetails.submittedAt).toLocaleDateString() : null],
                    ['Verified at', bankAccountDetails.verifiedAt ? new Date(bankAccountDetails.verifiedAt).toLocaleDateString() : null],
                  ].filter(([_, v]) => v !== null && v !== undefined).map(([label, value]) => (
                    <div key={label} className="flex items-start justify-between gap-4 border-b border-outline-variant/40 pb-2 last:border-0 last:pb-0">
                      <dt className="shrink-0 text-secondary">{label}</dt>
                      <dd className="min-w-0 break-words text-right font-semibold text-on-surface">
                        {label === 'Verification' && value ? (
                          <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            String(value).toLowerCase() === 'verified'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : String(value).toLowerCase() === 'rejected'
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}>
                            <Icon name={String(value).toLowerCase() === 'verified' ? 'check_circle' : String(value).toLowerCase() === 'rejected' ? 'cancel' : 'pending'} size={12} />
                            {value}
                          </span>
                        ) : label === 'Account number' ? (
                          <span className="font-mono font-bold tracking-wider">{value || '—'}</span>
                        ) : label === 'IFSC' ? (
                          <span className="font-mono font-bold text-primary">{value || '—'}</span>
                        ) : (
                          <span className="capitalize">{value || '—'}</span>
                        )}
                      </dd>
                    </div>
                  ))}
                  </dl>

                  {String(bankAccountDetails.verificationStatus).toLowerCase() === 'pending' && (
                    <div className="mt-3.5 pt-3 border-t border-outline-variant/50 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={bankStatusUpdating}
                        onClick={() => handleVerifyBankStatus('verified')}
                        className="app-button flex-1 py-1.5 px-2.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1 shadow-sm disabled:opacity-50"
                      >
                        <Icon name="check_circle" size={14} />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={bankStatusUpdating}
                        onClick={() => handleVerifyBankStatus('rejected')}
                        className="app-button flex-1 py-1.5 px-2.5 text-xs font-bold rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Icon name="cancel" size={14} />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-lg border border-dashed border-outline-variant bg-surface p-4 text-center space-y-2">
                  <p className="text-xs text-secondary">No bank account details provided yet.</p>
                  <button
                    type="button"
                    onClick={openBankForm}
                    className="app-button app-button-primary px-3 py-1.5 text-xs font-bold rounded-lg inline-flex items-center gap-1 shadow-sm"
                  >
                    <Icon name="add" size={14} />
                    <span>Register Bank Account</span>
                  </button>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-4">
              <div className="mb-4 flex items-center gap-2">
                <Icon name="insert_chart" size={18} className="text-primary" />
                <h5 className="text-sm font-bold text-on-surface">Performance Highlights</h5>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-outline-variant/50 bg-surface p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-secondary">Total trips</p>
                  <p className="mt-1 text-lg font-bold text-on-surface">{selectedDriver.totalRides || 0}</p>
                </div>
                <div className="rounded-lg border border-outline-variant/50 bg-surface p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-secondary">Total earnings</p>
                  <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">₹{selectedDriver.totalEarnings?.toLocaleString('en-IN') || '0'}</p>
                </div>
                <div className="col-span-2 rounded-lg border border-outline-variant/50 bg-surface p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-secondary">Verification</p>
                  <p className={`mt-1 font-bold ${selectedDriver.isVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {selectedDriver.isVerified ? 'Verified Partner' : 'Pending Verification'}
                  </p>
                </div>
              </div>
            </section>
          </aside>
          </div>
        </div>

        <div className="flex gap-3 border-t border-outline-variant/70 bg-surface px-6 py-4">
          {selectedDriver.email && (
            <button
              type="button"
              onClick={() => {
                setEmailModal({
                  open: true,
                  driver: selectedDriver,
                  recipientEmail: selectedDriver.email || '',
                  subject: 'Important Notice regarding your Torkk Partner Account',
                  message: `Dear ${selectedDriver.name},\n\nWe are writing to you regarding your Torkk driver partner account.\n\nBest regards,\nTorkk Partner Operations`,
                  loading: false,
                })
              }}
              className="app-button app-button-secondary py-2.5 px-3.5 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5"
              title="Send email to this driver"
            >
              <Icon name="mail" size={16} />
              <span>Email Driver</span>
            </button>
          )}
          {selectedDriver.status === 'suspended' ? (
            <button
              type="button"
              onClick={async () => {
                await handleActivate(selectedDriver)
                setDrawerOpen(false)
              }}
              className="app-button app-button-primary ml-auto min-w-40 px-5 py-2.5 text-xs font-bold rounded-xl"
            >
              Reactivate Driver
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openSuspendDialog(selectedDriver)}
              className="app-button app-button-danger ml-auto min-w-40 px-5 py-2.5 text-xs font-bold rounded-xl"
            >
              Suspend Driver
            </button>
          )}
        </div>
      </div>
    
        {/* Add / Edit Bank Account Modal */}
        {bankModalOpen && (
          <div className="app-modal-backdrop z-[70]" onClick={() => setBankModalOpen(false)}>
            <div className="app-modal max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
                <div className="flex items-center gap-2">
                  <Icon name="account_balance" size={20} className="text-primary" />
                  <h3 className="text-base font-bold text-on-surface">
                    {bankAccountDetails ? 'Edit Bank Account' : 'Register Bank Account'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBankModalOpen(false)}
                  className="p-1 rounded-lg text-secondary hover:text-on-surface"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveBankForm} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-secondary mb-1">Account Holder Name *</label>
                  <input
                    type="text"
                    required
                    value={bankFormData.accountHolderName}
                    onChange={(e) => setBankFormData({ ...bankFormData, accountHolderName: e.target.value })}
                    placeholder="As per bank passbook"
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-secondary mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={bankFormData.bankName}
                      onChange={(e) => setBankFormData({ ...bankFormData, bankName: e.target.value })}
                      placeholder="e.g. HDFC Bank"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-secondary mb-1">Branch Name</label>
                    <input
                      type="text"
                      value={bankFormData.branchName}
                      onChange={(e) => setBankFormData({ ...bankFormData, branchName: e.target.value })}
                      placeholder="e.g. Connaught Place"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-secondary mb-1">Bank Account Number *</label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={bankFormData.accountNumber}
                    onChange={(e) => setBankFormData({ ...bankFormData, accountNumber: e.target.value })}
                    placeholder="Enter 9-18 digit account number"
                    className="app-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-secondary mb-1">Confirm Account Number *</label>
                  <input
                    type="text"
                    required
                    value={bankFormData.confirmAccountNumber}
                    onChange={(e) => setBankFormData({ ...bankFormData, confirmAccountNumber: e.target.value })}
                    placeholder="Re-enter bank account number"
                    className="app-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-secondary mb-1">IFSC Code *</label>
                    <input
                      type="text"
                      required
                      maxLength={11}
                      value={bankFormData.ifscCode}
                      onChange={(e) => setBankFormData({ ...bankFormData, ifscCode: e.target.value.toUpperCase() })}
                      placeholder="e.g. HDFC0000028"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-secondary mb-1">Account Type</label>
                    <select
                      value={bankFormData.accountType}
                      onChange={(e) => setBankFormData({ ...bankFormData, accountType: e.target.value })}
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    >
                      <option value="savings">Savings Account</option>
                      <option value="current">Current Account</option>
                      <option value="salary">Salary Account</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-secondary mb-1">Verification Status</label>
                  <select
                    value={bankFormData.verificationStatus}
                    onChange={(e) => setBankFormData({ ...bankFormData, verificationStatus: e.target.value })}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="verified">Verified (Approved for payouts)</option>
                    <option value="pending">Pending Verification</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
                  <button
                    type="button"
                    onClick={() => setBankModalOpen(false)}
                    className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bankSubmitting}
                    className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40"
                  >
                    {bankSubmitting ? 'Saving...' : 'Save Bank Details'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
    </div>
  )
}

