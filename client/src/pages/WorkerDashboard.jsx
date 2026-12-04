import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { SKILLS } from '../constants';

const EMPTY_FORM = {
  skill: 'plumber', city: '', locality: '', experienceYears: 0, dailyRate: '', bio: '',
};

const AVAILABILITY = [
  { value: 'available', label: 'Available' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'unavailable', label: 'Unavailable' },
];

export default function WorkerDashboard() {
  const [worker, setWorker] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  const fillForm = (w) => setForm({
    skill: w.skill, city: w.city, locality: w.locality,
    experienceYears: w.experienceYears, dailyRate: w.dailyRate, bio: w.bio,
  });

  useEffect(() => {
    api.get('/workers/me')
      .then((res) => { setWorker(res.data); fillForm(res.data); })
      .catch((err) => {
        if (err.response?.status !== 404) setError('Could not load your profile');
      })
      .finally(() => setLoading(false));
    api.get('/contacts/worker').then((res) => setContacts(res.data)).catch(() => {});
  }, []);

  const showError = (err, fallback) => {
    setMessage('');
    setError(err.response?.data?.message || fallback);
  };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    const body = {
      ...form,
      experienceYears: Number(form.experienceYears) || 0,
      dailyRate: Number(form.dailyRate),
    };
    try {
      const res = worker
        ? await api.patch('/workers/' + worker._id, body)
        : await api.post('/workers', body);
      setWorker(res.data);
      fillForm(res.data);
      setMessage(worker ? 'Profile saved' : 'Profile created');
    } catch (err) { showError(err, 'Could not save profile'); }
  };

  const setAvailability = async (availability) => {
    setError('');
    try {
      const res = await api.patch('/workers/' + worker._id + '/availability', { availability });
      setWorker(res.data);
      setMessage('Availability updated');
    } catch (err) { showError(err, 'Could not update availability'); }
  };

  const upload = async (e, path, field) => {
    if (!e.target.files.length) return;
    setError('');
    setUploading(true);
    // Do not set Content-Type yourself; the browser adds the boundary
    const formData = new FormData();
    for (const file of e.target.files) formData.append(field, file);
    try {
      const res = await api.post('/workers/' + worker._id + path, formData);
      setWorker(res.data);
      setMessage('Photo uploaded');
    } catch (err) { showError(err, 'Upload failed'); }
    setUploading(false);
    e.target.value = '';
  };

  if (loading) return <p className="p-6">Loading...</p>;

  return (
    <div className="max-w-3xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">Worker Dashboard</h1>
      {message && <p className="text-green-700 mb-2">{message}</p>}
      {error && <p className="text-red-600 mb-2">{error}</p>}
      {worker && (
        <p className="mb-4">
          <Link to={'/worker/' + worker._id} className="underline text-teal-700">
            View my public profile
          </Link>
          {worker.isVerified
            ? <span className="ml-2 text-xs bg-green-600 text-white px-2 py-0.5 rounded">Verified</span>
            : <span className="ml-2 text-sm text-gray-500">(waiting for admin verification)</span>}
        </p>
      )}

      <h2 className="text-xl font-bold mb-2">{worker ? 'Edit profile' : 'Create profile'}</h2>
      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-3 border rounded p-4">
        <label className="flex flex-col">Skill
          <select name="skill" value={form.skill} onChange={handleChange}
            className="border p-2 rounded capitalize">
            {SKILLS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="flex flex-col">City
          <input name="city" value={form.city} onChange={handleChange} required
            className="border p-2 rounded" />
        </label>
        <label className="flex flex-col">Locality
          <input name="locality" value={form.locality} onChange={handleChange}
            className="border p-2 rounded" />
        </label>
        <label className="flex flex-col">Experience (years)
          <input name="experienceYears" type="number" min="0" value={form.experienceYears}
            onChange={handleChange} className="border p-2 rounded" />
        </label>
        <label className="flex flex-col">Daily rate (Rs)
          <input name="dailyRate" type="number" min="0" value={form.dailyRate}
            onChange={handleChange} required className="border p-2 rounded" />
        </label>
        <label className="flex flex-col md:col-span-2">Bio
          <textarea name="bio" maxLength={300} value={form.bio} onChange={handleChange}
            className="border p-2 rounded" />
        </label>
        <button className="bg-teal-700 text-white p-2 rounded md:col-span-2">
          {worker ? 'Save profile' : 'Create profile'}
        </button>
      </form>

      {worker && (
        <>
          <h2 className="text-xl font-bold mt-6 mb-2">Availability</h2>
          <div className="flex gap-2">
            {AVAILABILITY.map((a) => (
              <button key={a.value} onClick={() => setAvailability(a.value)}
                className={'px-4 py-2 rounded border ' + (worker.availability === a.value
                  ? 'bg-teal-700 text-white' : 'border-teal-700 text-teal-700')}>
                {a.label}
              </button>
            ))}
          </div>

          <h2 className="text-xl font-bold mt-6 mb-2">Photos</h2>
          <div className="flex flex-col gap-3">
            <label>Profile photo:{' '}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading}
                onChange={(e) => upload(e, '/profile-photo', 'photo')} />
            </label>
            <label>Work photos ({worker.workPhotos.length}/5):{' '}
              <input type="file" multiple accept="image/jpeg,image/png,image/webp"
                disabled={uploading || worker.workPhotos.length >= 5}
                onChange={(e) => upload(e, '/photos', 'photos')} />
            </label>
            {uploading && <p>Uploading...</p>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-3">
            {worker.workPhotos.map((url) => (
              <img key={url} src={url} alt="Work sample" className="w-full h-32 object-cover rounded" />
            ))}
          </div>

          <h2 className="text-xl font-bold mt-6 mb-2">Contact history</h2>
          {contacts.length === 0 && <p>No one has contacted you yet.</p>}
          {contacts.map((c) => (
            <div key={c._id} className="border-b py-2 flex justify-between">
              <span>{c.consumer?.name}</span>
              <span>{new Date(c.createdAt).toLocaleDateString()}</span>
              <span className="capitalize">{c.status}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
