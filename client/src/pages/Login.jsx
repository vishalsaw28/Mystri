import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/authContextValue';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const user = await login(form.email, form.password);
      if (user.role === 'worker') navigate('/worker/dashboard');
      else if (user.role === 'admin') navigate('/admin');
      else navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-10 p-6 border rounded">
      <h1 className="text-2xl font-bold mb-4">Login</h1>
      {error && <p className="text-red-600 mb-2">{error}</p>}
      <input name="email" type="email" placeholder="Email" value={form.email}
        onChange={handleChange} className="border w-full p-2 mb-3 rounded" required />
      <input name="password" type="password" placeholder="Password" value={form.password}
        onChange={handleChange} className="border w-full p-2 mb-3 rounded" required />
      <button className="bg-teal-700 text-white w-full p-2 rounded">Login</button>
      <p className="mt-3 text-sm">
        New here? <Link to="/register" className="underline">Register</Link>
      </p>
    </form>
  );
}
