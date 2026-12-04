import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Search from './pages/Search';
import WorkerProfile from './pages/WorkerProfile';
import WorkerDashboard from './pages/WorkerDashboard';
import MyContacts from './pages/MyContacts';
import AdminPanel from './pages/AdminPanel';

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/search" element={<Search />} />
        <Route path="/worker/:id" element={<WorkerProfile />} />
        <Route
          path="/worker/dashboard"
          element={<ProtectedRoute role="worker"><WorkerDashboard /></ProtectedRoute>}
        />
        <Route
          path="/consumer/contacts"
          element={<ProtectedRoute role="consumer"><MyContacts /></ProtectedRoute>}
        />
        <Route
          path="/admin"
          element={<ProtectedRoute role="admin"><AdminPanel /></ProtectedRoute>}
        />
      </Routes>
    </>
  );
}
