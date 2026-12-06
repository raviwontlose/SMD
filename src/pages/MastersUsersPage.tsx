import React, { useCallback, useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiCall } from '../services/api';
import { AvKit, Host, ManagedUser, MastersBundle, ProgrammeTypeMaster, UserRole, Venue } from '../types/sevarthi';
import { useToast } from '../components/Toast';

type MasterTab = 'venues' | 'hosts' | 'avkits' | 'types' | 'users';

export function MastersUsersPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<MasterTab>('venues');
  const [masters, setMasters] = useState<MastersBundle | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Venue Modal
  const [venueModal, setVenueModal] = useState<Partial<Venue> | null>(null);
  // Host Modal
  const [hostModal, setHostModal] = useState<Partial<Host> | null>(null);
  // AV Kit Modal
  const [avModal, setAvModal] = useState<Partial<AvKit> | null>(null);
  // User Modal
  const [userModal, setUserModal] = useState<(Partial<ManagedUser> & { password?: string }) | null>(null);
  // Password reset modal
  const [resetPwUser, setResetPwUser] = useState<ManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [mRes, uRes] = await Promise.all([
      apiCall<MastersBundle>('masters.getAll', {}),
      apiCall<{ users: ManagedUser[] }>('users.list', {}),
    ]);
    setLoading(false);
    if (mRes.ok && mRes.data) setMasters(mRes.data);
    if (uRes.ok && uRes.data) setUsers(uRes.data.users);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const saveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!venueModal) return;
    const res = await apiCall('venues.save', venueModal as Record<string, unknown>);
    if (res.ok) {
      showToast('Venue saved.', 'success');
      setVenueModal(null);
      loadAll();
    } else showToast(res.error?.message || 'Error saving venue.', 'error');
  };

  const saveHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostModal) return;
    const res = await apiCall('hosts.save', hostModal as Record<string, unknown>);
    if (res.ok) {
      showToast('Host saved.', 'success');
      setHostModal(null);
      loadAll();
    } else showToast(res.error?.message || 'Error saving host.', 'error');
  };

  const saveAvKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avModal) return;
    const res = await apiCall('avKits.save', avModal as Record<string, unknown>);
    if (res.ok) {
      showToast('AV Kit saved.', 'success');
      setAvModal(null);
      loadAll();
    } else showToast(res.error?.message || 'Error saving AV Kit.', 'error');
  };

  const saveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userModal) return;
    const action = userModal.userId ? 'users.update' : 'users.create';
    const res = await apiCall(action, userModal as Record<string, unknown>);
    if (res.ok) {
      showToast('User saved.', 'success');
      setUserModal(null);
      loadAll();
    } else showToast(res.error?.message || 'Error saving user.', 'error');
  };

  const submitResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwUser) return;
    const res = await apiCall('users.resetPassword', { userId: resetPwUser.userId, password: newPassword });
    if (res.ok) {
      showToast('Password updated.', 'success');
      setResetPwUser(null);
      setNewPassword('');
    } else showToast(res.error?.message || 'Error resetting password.', 'error');
  };

  const toggleTypeActive = async (pt: ProgrammeTypeMaster) => {
    const res = await apiCall('programmeTypes.save', { typeId: pt.typeId, active: !pt.active });
    if (res.ok) loadAll();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            ['venues', 'Venues'],
            ['hosts', 'Hosts'],
            ['avkits', 'AV Kits'],
            ['types', 'Programme Types'],
            ['users', 'Users'],
          ] as Array<[MasterTab, string]>).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'venues' && (
          <button type="button" onClick={() => setVenueModal({ active: true })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Add Venue
          </button>
        )}
        {tab === 'hosts' && (
          <button type="button" onClick={() => setHostModal({ active: true })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Add Host
          </button>
        )}
        {tab === 'avkits' && (
          <button type="button" onClick={() => setAvModal({ active: true })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Add AV Kit
          </button>
        )}
        {tab === 'users' && (
          <button type="button" onClick={() => setUserModal({ role: 'OPERATOR', active: true })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Add User
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading master records...</div>
        ) : tab === 'venues' ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="text-left px-4 py-3 font-medium">Venue Name</th>
                <th className="text-left px-4 py-3 font-medium">Area</th>
                <th className="text-left px-4 py-3 font-medium">Contact</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(masters?.venues || []).map((v) => (
                <tr key={v.venueId}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{v.name}</td>
                  <td className="px-4 py-3">{v.area}</td>
                  <td className="px-4 py-3 text-slate-600">{v.contactPerson || '—'}</td>
                  <td className="px-4 py-3">{v.active ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setVenueModal(v)} className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 'hosts' ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="text-left px-4 py-3 font-medium">Host Name</th>
                <th className="text-left px-4 py-3 font-medium">Mobile</th>
                <th className="text-left px-4 py-3 font-medium">Address / Notes</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(masters?.hosts || []).map((h) => (
                <tr key={h.hostId}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{h.name}</td>
                  <td className="px-4 py-3 font-mono-tabular">{h.mobile}</td>
                  <td className="px-4 py-3 text-slate-600">{h.addressNotes || '—'}</td>
                  <td className="px-4 py-3">{h.active ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setHostModal(h)} className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 'avkits' ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="text-left px-4 py-3 font-medium">Kit Name</th>
                <th className="text-left px-4 py-3 font-medium">Notes</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(masters?.avKits || []).map((k) => (
                <tr key={k.avKitId}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{k.name}</td>
                  <td className="px-4 py-3 text-slate-600">{k.notes || '—'}</td>
                  <td className="px-4 py-3">{k.active ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setAvModal(k)} className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 'types' ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="text-left px-4 py-3 font-medium">Code</th>
                <th className="text-left px-4 py-3 font-medium">Name</th>
                <th className="text-right px-4 py-3 font-medium">Daily Limit</th>
                <th className="text-right px-4 py-3 font-medium">Duration (mins)</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(masters?.programmeTypes || []).map((pt) => (
                <tr key={pt.typeId}>
                  <td className="px-4 py-3 font-mono-tabular">{pt.code}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{pt.name}</td>
                  <td className="px-4 py-3 text-right font-mono-tabular">{pt.dailyLimit}</td>
                  <td className="px-4 py-3 text-right font-mono-tabular">{pt.defaultDurationMins}</td>
                  <td className="px-4 py-3">{pt.active ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => toggleTypeActive(pt)} className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50">
                      {pt.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="text-left px-4 py-3 font-medium">Name</th>
                <th className="text-left px-4 py-3 font-medium">Username</th>
                <th className="text-left px-4 py-3 font-medium">Role</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Last Login</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => (
                <tr key={u.userId}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{u.name}</td>
                  <td className="px-4 py-3 font-mono-tabular">{u.username}</td>
                  <td className="px-4 py-3">{u.role}</td>
                  <td className="px-4 py-3">{u.active ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-3 font-mono-tabular text-slate-500">{u.lastLoginAt || 'Never'}</td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    <button type="button" onClick={() => setUserModal(u)} className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50">
                      Edit
                    </button>
                    <button type="button" onClick={() => setResetPwUser(u)} className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50">
                      Reset Password
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Venue Modal */}
      {venueModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold">{venueModal.venueId ? 'Edit Venue' : 'Add Venue'}</h3>
              <button type="button" onClick={() => setVenueModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={saveVenue} className="space-y-3 text-xs">
              <input type="text" required placeholder="Venue Name *" value={venueModal.name || ''} onChange={(e) => setVenueModal({ ...venueModal, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <input type="text" required placeholder="Area *" value={venueModal.area || ''} onChange={(e) => setVenueModal({ ...venueModal, area: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <input type="text" placeholder="Full Address" value={venueModal.address || ''} onChange={(e) => setVenueModal({ ...venueModal, address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <input type="text" placeholder="Contact Person" value={venueModal.contactPerson || ''} onChange={(e) => setVenueModal({ ...venueModal, contactPerson: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <input type="url" placeholder="Google Maps URL" value={venueModal.googleMapsUrl || ''} onChange={(e) => setVenueModal({ ...venueModal, googleMapsUrl: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <label className="flex items-center gap-2"><input type="checkbox" checked={venueModal.active !== false} onChange={(e) => setVenueModal({ ...venueModal, active: e.target.checked })} /> Active</label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setVenueModal(null)} className="px-3.5 py-2 rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-700 text-white font-medium">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Host Modal */}
      {hostModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold">{hostModal.hostId ? 'Edit Host' : 'Add Host'}</h3>
              <button type="button" onClick={() => setHostModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={saveHost} className="space-y-3 text-xs">
              <input type="text" required placeholder="Host Name *" value={hostModal.name || ''} onChange={(e) => setHostModal({ ...hostModal, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <input type="text" required placeholder="Mobile *" value={hostModal.mobile || ''} onChange={(e) => setHostModal({ ...hostModal, mobile: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular" />
              <textarea rows={2} placeholder="Address / Notes" value={hostModal.addressNotes || ''} onChange={(e) => setHostModal({ ...hostModal, addressNotes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <label className="flex items-center gap-2"><input type="checkbox" checked={hostModal.active !== false} onChange={(e) => setHostModal({ ...hostModal, active: e.target.checked })} /> Active</label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setHostModal(null)} className="px-3.5 py-2 rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-700 text-white font-medium">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AV Kit Modal */}
      {avModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold">{avModal.avKitId ? 'Edit AV Kit' : 'Add AV Kit'}</h3>
              <button type="button" onClick={() => setAvModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={saveAvKit} className="space-y-3 text-xs">
              <input type="text" required placeholder="AV Kit Name *" value={avModal.name || ''} onChange={(e) => setAvModal({ ...avModal, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <textarea rows={2} placeholder="Notes" value={avModal.notes || ''} onChange={(e) => setAvModal({ ...avModal, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <label className="flex items-center gap-2"><input type="checkbox" checked={avModal.active !== false} onChange={(e) => setAvModal({ ...avModal, active: e.target.checked })} /> Active</label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAvModal(null)} className="px-3.5 py-2 rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-700 text-white font-medium">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Modal */}
      {userModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold">{userModal.userId ? 'Edit User' : 'Add User'}</h3>
              <button type="button" onClick={() => setUserModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={saveUser} className="space-y-3 text-xs">
              <input type="text" required placeholder="Full Name *" value={userModal.name || ''} onChange={(e) => setUserModal({ ...userModal, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              {!userModal.userId && (
                <input type="text" required placeholder="Username *" value={userModal.username || ''} onChange={(e) => setUserModal({ ...userModal, username: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              )}
              <input type="email" placeholder="Email" value={userModal.email || ''} onChange={(e) => setUserModal({ ...userModal, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              {!userModal.userId && (
                <input type="password" required minLength={8} placeholder="Password (min 8 chars) *" value={userModal.password || ''} onChange={(e) => setUserModal({ ...userModal, password: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              )}
              <select value={userModal.role || 'OPERATOR'} onChange={(e) => setUserModal({ ...userModal, role: e.target.value as UserRole })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="OPERATOR">OPERATOR</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <label className="flex items-center gap-2"><input type="checkbox" checked={userModal.active !== false} onChange={(e) => setUserModal({ ...userModal, active: e.target.checked })} /> Active</label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setUserModal(null)} className="px-3.5 py-2 rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-700 text-white font-medium">Save User</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetPwUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-5 space-y-4">
            <h3 className="font-display text-base font-semibold">Reset Password: {resetPwUser.username}</h3>
            <form onSubmit={submitResetPassword} className="space-y-3 text-xs">
              <input type="password" required minLength={8} placeholder="New password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetPwUser(null)} className="px-3.5 py-2 rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-700 text-white font-medium">Update Password</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
