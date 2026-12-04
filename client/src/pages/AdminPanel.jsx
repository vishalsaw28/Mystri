import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';

export default function AdminPanel() {
  const [stats, setStats] = useState({});
  const [pending, setPending] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, p, r] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/workers/pending'),
        api.get('/admin/reports'),
      ]);
      setStats(s.data);
      setPending(p.data);
      setReports(r.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load admin data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (request) => {
    try {
      await request();
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    }
  };

  const verify = (id) => run(() => api.patch('/admin/workers/' + id + '/verify'));
  const suspend = (id) => run(() => api.patch('/admin/workers/' + id + '/suspend'));
  const closeReport = (id, status) => run(() => api.patch('/admin/reports/' + id, { status }));

  if (loading) return <p className="p-6">Loading...</p>;

  return (
    <div className="max-w-4xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">Admin Panel</h1>
      {error && <p className="text-red-600 mb-2">{error}</p>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="border rounded p-3"><p className="text-sm">Workers</p><p className="text-2xl font-bold">{stats.workers}</p></div>
        <div className="border rounded p-3"><p className="text-sm">Consumers</p><p className="text-2xl font-bold">{stats.consumers}</p></div>
        <div className="border rounded p-3"><p className="text-sm">Open reports</p><p className="text-2xl font-bold">{stats.openReports}</p></div>
      </div>

      <h2 className="text-xl font-bold mt-6 mb-2">Pending verification</h2>
      {pending.length === 0 && <p>No workers waiting.</p>}
      {pending.map((w) => (
        <div key={w._id} className="border p-3 mb-2 flex flex-wrap gap-2 justify-between">
          <span>
            <Link to={'/worker/' + w._id} className="underline">{w.user?.name}</Link>
            {' '}- <span className="capitalize">{w.skill}</span> - {w.city}
            <span className="text-sm text-gray-500"> ({w.user?.email}, {w.user?.phone})</span>
          </span>
          <span className="flex gap-3">
            <button onClick={() => verify(w._id)} className="text-green-700">Verify</button>
            <button onClick={() => suspend(w._id)} className="text-red-700">Suspend</button>
          </span>
        </div>
      ))}

      <h2 className="text-xl font-bold mt-6 mb-2">Open reports</h2>
      {reports.length === 0 && <p>No open reports.</p>}
      {reports.map((r) => (
        <div key={r._id} className="border p-3 mb-2">
          <p>
            <b>{r.worker?.user?.name}</b> reported by {r.reporter?.name}: {r.reason.replace('_', ' ')}
          </p>
          {r.description && <p className="text-sm">{r.description}</p>}
          <div className="flex gap-3 mt-1">
            <button onClick={() => closeReport(r._id, 'resolved')} className="text-green-700">Resolve</button>
            <button onClick={() => closeReport(r._id, 'dismissed')} className="text-gray-600">Dismiss</button>
            {r.worker && (
              <button onClick={() => suspend(r.worker._id)} className="text-red-700">Suspend worker</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
