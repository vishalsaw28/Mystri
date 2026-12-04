import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';

export const SKILLS = [
  'plumber', 'electrician', 'painter', 'carpenter', 'mason', 'welder', 'ac technician',
];

export default function Home() {
  const navigate = useNavigate();
  const [skill, setSkill] = useState('');
  const [city, setCity] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (skill) params.set('skill', skill);
    if (city.trim()) params.set('city', city.trim());
    navigate('/search?' + params.toString());
  };

  return (
    <div className="max-w-3xl mx-auto p-4 text-center">
      <h1 className="text-4xl font-bold text-teal-700 mt-10">SkillSetu</h1>
      <p className="text-lg mt-2 mb-8">Find skilled. Hire direct. Pay fair.</p>
      <form onSubmit={handleSubmit} className="flex flex-col md:flex-row gap-3 justify-center">
        <select value={skill} onChange={(e) => setSkill(e.target.value)}
          className="border p-2 rounded w-full md:w-auto capitalize">
          <option value="">Any skill</option>
          {SKILLS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City"
          className="border p-2 rounded w-full md:w-auto" />
        <button className="bg-teal-700 text-white px-6 py-2 rounded">Search</button>
      </form>
      <h2 className="text-xl font-bold mt-10 mb-3">Popular skills</h2>
      <div className="flex flex-wrap gap-2 justify-center">
        {SKILLS.map((s) => (
          <Link key={s} to={'/search?skill=' + encodeURIComponent(s)}
            className="border border-teal-700 text-teal-700 px-3 py-1 rounded-full capitalize hover:bg-teal-50">
            {s}
          </Link>
        ))}
      </div>
    </div>
  );
}
