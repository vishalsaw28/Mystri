import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/authContextValue';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <nav className="bg-teal-700 text-white px-6 py-3 flex justify-between items-center">
      <Link to="/" className="text-xl font-bold">SkillSetu</Link>
      <div className="flex gap-4 items-center">
        {!user && <Link to="/login">Login</Link>}
        {!user && <Link to="/register">Register</Link>}
        {user?.role === 'worker' && <Link to="/worker/dashboard">Dashboard</Link>}
        {user?.role === 'consumer' && <Link to="/consumer/contacts">My Contacts</Link>}
        {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
        {user && <button onClick={handleLogout}>Logout</button>}
      </div>
    </nav>
  );
}
