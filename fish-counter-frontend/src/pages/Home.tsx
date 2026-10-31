import { Banana, Eye, Fish, Timer } from 'lucide-react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext'

const STEPS = [
  {
    icon: Fish,
    title: '1. Pick your depth',
    text: 'Choose EASY, MEDIUM, HARD or HARDEST. Deeper water means trickier questions.',
  },
  {
    icon: Eye,
    title: '2. Look closely',
    text: 'Each round shows an underwater picture and a question - count the fish, add the chests, or work out the difference.',
  },
  {
    icon: Timer,
    title: '3. Beat the clock',
    text: 'Every round has a countdown set by the server. Answer faster and you score more.',
  },
  {
    icon: Banana,
    title: '4. Bounce back',
    text: 'Lost all your lives? Solve a bonus banana puzzle to earn one back, or restart the level.',
  },
]

export default function Home() {
  const { user } = useAuth()

  return (
    <div className="page">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <motion.span
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="badge bg-turquoise/15 text-turquoise"
          >
            A counting game with a splash
          </motion.span>
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="mt-4 text-4xl leading-tight sm:text-6xl"
          >
            Welcome to <span className="text-turquoise">Fish Counter</span>
          </motion.h1>
          <p className="mt-5 max-w-xl text-lg text-mist sm:text-xl">
            Dive in, count what you see and race the tide. Fish Counter shows you a busy underwater scene
            and asks a question about it. Answer correctly before the timer runs out to climb the levels
            and the leaderboard.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            {user ? (
              <Link to="/difficulty" className="btn btn-gold btn-lg">
                Play Now
              </Link>
            ) : (
              // Sign-in first; the login page then returns the player to /difficulty.
              <Link
                to="/login"
                state={{ from: { pathname: '/difficulty' } }}
                className="btn btn-gold btn-lg"
              >
                Play Now
              </Link>
            )}
            {!user && (
              <>
                <Link to="/login" className="btn btn-secondary btn-lg">
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary btn-lg">
                  Register
                </Link>
              </>
            )}
          </div>
          {!user && (
            <p className="mt-4 text-sm text-mist">
              You need a free account so your progress and scores are saved.
            </p>
          )}
        </div>

        {/* Decorative aquarium scene */}
        <div
          aria-hidden="true"
          className="card card-glow relative mx-auto aspect-[4/3] w-full max-w-xl overflow-hidden !p-0"
          style={{ background: 'linear-gradient(180deg, #0b5c86 0%, #103b5c 60%, #071e35 100%)' }}
        >
          <img src="/images/game-assets/fish-orange.svg" alt="" className="absolute top-[18%] left-[12%] w-28 animate-float sm:w-36" />
          <img src="/images/game-assets/fish-blue.svg" alt="" className="absolute top-[38%] right-[10%] w-24 animate-float [animation-delay:1.5s] sm:w-32" />
          <img src="/images/game-assets/fish-orange.svg" alt="" className="absolute top-[8%] right-[34%] w-16 -scale-x-100 animate-float [animation-delay:3s]" />
          <img src="/images/game-assets/coral.svg" alt="" className="absolute bottom-0 left-[6%] w-24 origin-bottom animate-sway sm:w-28" />
          <img src="/images/game-assets/coral.svg" alt="" className="absolute right-[24%] bottom-0 w-16 origin-bottom animate-sway [animation-delay:2s]" />
          <img src="/images/game-assets/treasure-chest.svg" alt="" className="absolute bottom-3 left-[44%] w-20 sm:w-24" />
          <img src="/images/game-assets/starfish.svg" alt="" className="absolute right-[6%] bottom-3 w-14" />
          <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-gold/30 to-transparent" />
        </div>
      </section>

      <section aria-labelledby="how-to-play" className="mt-20">
        <h2 id="how-to-play" className="text-3xl sm:text-4xl">
          How to play
        </h2>
        <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="card">
              <Icon aria-hidden="true" className="size-9 text-gold" />
              <h3 className="mt-4 text-xl">{title}</h3>
              <p className="mt-2 text-mist">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="card mt-14">
        <h2 className="text-2xl">About the game</h2>
        <p className="mt-3 max-w-3xl text-mist">
          Fish Counter is a web game built for the CIS045-3 Distributed Service Architectures module. This
          React front end talks to a Spring Boot REST API, which in turn fetches the puzzles from the
          university Fish Game service. The server owns the clock, your lives and every score, so the
          leaderboard is always fair.
        </p>
      </section>
    </div>
  )
}
