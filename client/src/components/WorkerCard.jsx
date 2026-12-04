import { Link } from 'react-router-dom';

export default function WorkerCard({ worker }) {
  return (
    <div className="border rounded p-4 flex gap-4 items-center">
      <img src={worker.profilePhoto || 'https://placehold.co/80x80'}
        alt={worker.user?.name} className="w-20 h-20 rounded-full object-cover" />
      <div className="flex-1">
        <h3 className="font-bold">
          {worker.user?.name}
          {worker.isVerified && (
            <span className="ml-2 text-xs bg-green-600 text-white px-2 py-0.5 rounded">
              Verified
            </span>
          )}
        </h3>
        <p className="capitalize">{worker.skill} - {worker.city}</p>
        <p>Rs {worker.dailyRate} per day</p>
        <p className="text-sm">Rating: {worker.avgRating} ({worker.totalReviews})</p>
        <p className="text-sm capitalize">{worker.availability}</p>
      </div>
      <Link to={'/worker/' + worker._id} className="bg-teal-700 text-white px-3 py-2 rounded">
        View
      </Link>
    </div>
  );
}
