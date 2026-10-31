import { Link } from 'react-router'

export default function NotFound() {
  return (
    <div className="page flex justify-center">
      <div className="card max-w-lg text-center">
        <img src="/images/game-assets/starfish.svg" alt="" className="mx-auto w-20" />
        <h1 className="mt-4 text-4xl">Lost at sea</h1>
        <p className="mt-2 text-mist">We could not find that page. Let us get you back to shore.</p>
        <Link to="/" className="btn btn-primary btn-lg mt-6">
          Back to the home page
        </Link>
      </div>
    </div>
  )
}
