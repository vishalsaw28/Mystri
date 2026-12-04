import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import WorkerCard from '../components/WorkerCard';
import { SKILLS } from '../constants';

export default function Search() {
  const [params, setParams] = useSearchParams();
  const [city, setCity] = useState(params.get('city') || '');
  const query = params.toString();
  const [result, setResult] = useState({ query: null, data: { workers: [], page: 1, totalPages: 1 }, error: '' });
  const loading = result.query !== query;
  const { data, error } = result;

  useEffect(() => {
    let active = true;
    api.get('/search?' + query)
      .then((res) => active && setResult({ query, data: res.data, error: '' }))
      .catch((err) => active && setResult((r) => ({
        ...r, query, error: err.response?.data?.message || 'Could not load workers',
      })));
    return () => { active = false; };
  }, [query]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.set('page', '1');
    setParams(next);
  };

  const goToPage = (p) => {
    const next = new URLSearchParams(params);
    next.set('page', p);
    setParams(next);
  };

  return (
    <div className="max-w-3xl mx-auto p-4">
      <div className="flex flex-wrap gap-3 mb-4">
        <select value={params.get('skill') || ''}
          onChange={(e) => setFilter('skill', e.target.value)}
          className="border p-2 rounded capitalize">
          <option value="">Any skill</option>
          {SKILLS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <form onSubmit={(e) => { e.preventDefault(); setFilter('city', city.trim()); }}>
          <input value={city} onChange={(e) => setCity(e.target.value)}
            onBlur={() => setFilter('city', city.trim())}
            placeholder="City" className="border p-2 rounded" />
        </form>
        <select value={params.get('minRating') || ''}
          onChange={(e) => setFilter('minRating', e.target.value)}
          className="border p-2 rounded">
          <option value="">Any rating</option>
          <option value="3">3+ stars</option>
          <option value="4">4+ stars</option>
        </select>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={params.get('available') === 'true'}
            onChange={(e) => setFilter('available', e.target.checked ? 'true' : '')} />
          Available now
        </label>
      </div>
      {loading && <p>Loading...</p>}
      {error && <p className="text-red-600">{error}</p>}
      {!loading && !error && data.workers.length === 0 && <p>No workers found.</p>}
      <div className="space-y-3">
        {data.workers.map((w) => <WorkerCard key={w._id} worker={w} />)}
      </div>
      <div className="flex gap-3 mt-4 items-center">
        <button disabled={data.page <= 1} onClick={() => goToPage(data.page - 1)}
          className="border px-3 py-1 rounded disabled:opacity-40">Prev</button>
        <span>Page {data.page} of {data.totalPages}</span>
        <button disabled={data.page >= data.totalPages} onClick={() => goToPage(data.page + 1)}
          className="border px-3 py-1 rounded disabled:opacity-40">Next</button>
      </div>
    </div>
  );
}
