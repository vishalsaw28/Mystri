import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="max-w-3xl mx-auto p-6 text-center">
      <h1 className="text-3xl font-bold mt-10">404 - Page not found</h1>
      <p className="mt-2">The page you are looking for does not exist.</p>
      <Link to="/" className="inline-block mt-4 bg-teal-700 text-white px-4 py-2 rounded">Go home</Link>
    </div>
  );
}
