import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/authContextValue';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '', role: 'consumer',
  });
  const [error, setError] = useState('');

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const user = await register(form);
      navigate(user.role === 'worker' ? '/worker/dashboard' : '/');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-10 p-6 border rounded">
      <h1 className="text-2xl font-bold mb-4">Register</h1>
      {error && <p className="text-red-600 mb-2">{error}</p>}
      <input name="name" placeholder="Full name" value={form.name}
        onChange={handleChange} className="border w-full p-2 mb-3 rounded" required />
      <input name="email" type="email" placeholder="Email" value={form.email}
        onChange={handleChange} className="border w-full p-2 mb-3 rounded" required />
      <input name="phone" type="tel" placeholder="Phone number" value={form.phone}
        onChange={handleChange} className="border w-full p-2 mb-3 rounded" required />
      <input name="password" type="password" placeholder="Password (6+ characters)"
        value={form.password} onChange={handleChange} minLength={6}
        className="border w-full p-2 mb-3 rounded" required />
      <div className="flex gap-4 mb-4">
        <label className="flex items-center gap-1">
          <input type="radio" name="role" value="worker"
            checked={form.role === 'worker'} onChange={handleChange} />
          I am a worker
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" name="role" value="consumer"
            checked={form.role === 'consumer'} onChange={handleChange} />
          I want to hire
        </label>
      </div>
      <button className="bg-teal-700 text-white w-full p-2 rounded">Register</button>
      <p className="mt-3 text-sm">
        Already have an account? <Link to="/login" className="underline">Login</Link>
      </p>
    </form>
  );
}
