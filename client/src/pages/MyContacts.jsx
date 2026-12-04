import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';

function ReviewForm({ contactId, onDone }) {
  const [rating, setRating] = useState('5');
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/reviews', { contactId, rating: Number(rating), text });
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save review');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-2 space-y-2">
      {error && <p className="text-red-600">{error}</p>}
      <select value={rating} onChange={(e) => setRating(e.target.value)} className="border p-2 rounded">
        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
      </select>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500}
        placeholder="How was the work?" className="border p-2 rounded w-full" />
      <button className="bg-teal-700 text-white px-4 py-2 rounded">Submit review</button>
    </form>
  );
}

export default function MyContacts() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openForm, setOpenForm] = useState(null);

  useEffect(() => {
    api.get('/contacts/mine')
      .then((res) => setContacts(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Could not load contacts'))
      .finally(() => setLoading(false));
  }, []);

  const markReviewed = (id) => {
    setContacts(contacts.map((c) => (
      c._id === id ? { ...c, reviewed: true, status: 'completed' } : c)));
    setOpenForm(null);
  };

  if (loading) return <p className="p-6">Loading...</p>;

  return (
    <div className="max-w-3xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">My Contacts</h1>
      {error && <p className="text-red-600">{error}</p>}
      {!error && contacts.length === 0 && (
        <p>You have not contacted anyone yet. <Link to="/search" className="underline">Find a worker</Link></p>
      )}
      {contacts.map((c) => (
        <div key={c._id} className="border rounded p-3 mb-2">
          <div className="flex flex-wrap justify-between gap-2">
            {c.worker
              ? <Link to={'/worker/' + c.worker._id} className="font-bold underline">{c.worker.user?.name}</Link>
              : <span className="font-bold">Worker removed</span>}
            <span className="capitalize">{c.worker?.skill}</span>
            <span>{new Date(c.createdAt).toLocaleDateString()}</span>
            <span className="capitalize">{c.status}</span>
          </div>
          {c.reviewed && <p className="text-green-700 text-sm mt-1">Reviewed</p>}
          {!c.reviewed && c.worker && openForm !== c._id && (
            <button onClick={() => setOpenForm(c._id)} className="text-teal-700 underline mt-1">
              Rate this worker
            </button>
          )}
          {openForm === c._id && <ReviewForm contactId={c._id} onDone={() => markReviewed(c._id)} />}
        </div>
      ))}
    </div>
  );
}
