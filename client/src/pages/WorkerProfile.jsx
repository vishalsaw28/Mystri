import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/authContextValue';
import { REPORT_REASONS } from '../constants';

export default function WorkerProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [worker, setWorker] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [report, setReport] = useState({ reason: 'fake_profile', description: '' });
  const [reportMsg, setReportMsg] = useState('');

  useEffect(() => {
    api.get('/workers/' + id)
      .then((res) => setWorker(res.data))
      .catch(() => setError('Worker not found'));
    api.get('/reviews/' + id).then((res) => setReviews(res.data)).catch(() => {});
  }, [id]);

  const showPhone = async () => {
    if (!user) return navigate('/login');
    setError('');
    try {
      const res = await api.post('/contacts', { workerId: id });
      setPhone(res.data.phone);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not get phone');
    }
  };

  const openReport = () => {
    if (!user) return navigate('/login');
    setShowReport(!showReport);
    setReportMsg('');
  };

  const sendReport = async (e) => {
    e.preventDefault();
    try {
      await api.post('/reports', { workerId: id, ...report });
      setReportMsg('Report sent. Thank you.');
      setShowReport(false);
    } catch (err) {
      setReportMsg(err.response?.data?.message || 'Could not report');
    }
  };

  if (error && !worker) return <p className="p-6">{error}</p>;
  if (!worker) return <p className="p-6">Loading...</p>;

  return (
    <div className="max-w-3xl mx-auto p-4">
      <div className="flex gap-4 items-center">
        <img src={worker.profilePhoto || 'https://placehold.co/100x100'} alt={worker.user?.name}
          className="w-24 h-24 rounded-full object-cover" />
        <div>
          <h1 className="text-2xl font-bold">
            {worker.user?.name}
            {worker.isVerified && (
              <span className="ml-2 text-xs bg-green-600 text-white px-2 py-0.5 rounded align-middle">
                Verified
              </span>
            )}
          </h1>
          <p className="capitalize">
            {worker.skill} - {worker.city}{worker.locality ? ', ' + worker.locality : ''}
          </p>
          <p>Rs {worker.dailyRate} per day - {worker.experienceYears} years experience</p>
          <p>Rating: {worker.avgRating} ({worker.totalReviews} reviews)</p>
          <p className="text-sm capitalize">Availability: {worker.availability}</p>
        </div>
      </div>
      {worker.bio && <p className="mt-3">{worker.bio}</p>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-4">
        {worker.workPhotos.map((url) => (
          <img key={url} src={url} alt="Work sample" className="w-full h-32 object-cover rounded" />
        ))}
      </div>
      <div className="mt-4 flex gap-3 items-center">
        {phone
          ? <a href={'tel:' + phone} className="text-lg font-bold text-teal-700">{phone}</a>
          : (
            <button onClick={showPhone} className="bg-teal-700 text-white px-4 py-2 rounded">
              Show phone number
            </button>
          )}
        <button onClick={openReport} className="text-red-600 underline">Report</button>
      </div>
      {error && <p className="text-red-600 mt-2">{error}</p>}
      {reportMsg && <p className="mt-2">{reportMsg}</p>}
      {showReport && (
        <form onSubmit={sendReport} className="border rounded p-3 mt-3 space-y-2">
          <select value={report.reason}
            onChange={(e) => setReport({ ...report, reason: e.target.value })}
            className="border p-2 rounded w-full">
            {REPORT_REASONS.map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}
          </select>
          <textarea value={report.description} placeholder="What happened? (optional)"
            onChange={(e) => setReport({ ...report, description: e.target.value })}
            className="border p-2 rounded w-full" />
          <button className="bg-red-600 text-white px-4 py-2 rounded">Send report</button>
        </form>
      )}
      <h2 className="text-xl font-bold mt-6 mb-2">Reviews</h2>
      {reviews.length === 0 && <p>No reviews yet.</p>}
      {reviews.map((r) => (
        <div key={r._id} className="border-b py-2">
          <p><b>{r.consumer?.name}</b> - {r.rating} / 5</p>
          <p>{r.text}</p>
        </div>
      ))}
    </div>
  );
}
