import { Home } from 'lucide-react'
import { Link } from 'react-router'

export default function NotFound() {
  return (
    <div className="page flex justify-center">
      <div className="card w-full max-w-2xl overflow-hidden !p-0 text-center">
        <img
          src="/images/not-found.jpg"
          alt=""
          aria-hidden="true"
          width={1200}
          height={800}
          className="aspect-[3/2] max-h-80 w-full object-cover"
        />
        <div className="px-6 pt-6 pb-8">
          <p className="font-display text-6xl font-bold text-gold">404</p>
          <h1 className="mt-2 text-4xl">Lost at sea</h1>
          <p className="mt-2 text-mist">We could not find that page. Let us get you back to shore.</p>
          <Link to="/" className="btn btn-primary btn-lg mt-6">
            <Home aria-hidden="true" className="size-5" />
            Back to the home page
          </Link>
        </div>
      </div>
    </div>
  )
}
