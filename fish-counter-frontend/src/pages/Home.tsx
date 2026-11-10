import { Banana, Eye, Fish, Play, Timer } from 'lucide-react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext'
import { DIFFICULTY_THEME } from '../theme/difficulty'
import { DIFFICULTIES } from '../types'

const STEPS = [
  {
    icon: Fish,
    tone: 'from-[#5fe3cf] to-[#2fb3c9]',
    title: 'Pick your depth',
    text: 'Choose EASY, MEDIUM, HARD or HARDEST. Deeper water means trickier questions.',
  },
  {
    icon: Eye,
    tone: 'from-[#8fb8ff] to-[#4f7bff]',
    title: 'Look closely',
    text: 'Each round shows an underwater picture and a question - count the fish, add the chests, or work out the difference.',
  },
  {
    icon: Timer,
    tone: 'from-[#ffd866] to-[#f2a541]',
    title: 'Beat the clock',
    text: 'Every round has a countdown set by the server. Answer faster and you score more.',
  },
  {
    icon: Banana,
    tone: 'from-[#ff8aa3] to-[#e9587a]',
    title: 'Bounce back',
    text: 'Lost all your lives? Solve a bonus banana puzzle to earn one back, or restart the level.',
  },
]

export default function Home() {
  const { user } = useAuth()
  // Signed-out players log in first; the login page then returns them to /difficulty.
  const playTarget = user ? { to: '/difficulty' } : { to: '/login', state: { from: { pathname: '/difficulty' } } }

  return (
    <div className="page">
      <section className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <motion.span
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="badge bg-gold/15 text-gold"
          >
            A counting game with a splash
          </motion.span>
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="mt-4 text-5xl leading-[1.05] sm:text-7xl"
          >
            Welcome to <span className="text-gold drop-shadow-[0_4px_0_#a8641c]">Fish Counter</span>
          </motion.h1>
          <p className="mt-5 max-w-xl text-lg text-mist sm:text-xl">
            Dive in, count what you see and race the tide. Fish Counter shows you a busy underwater scene
            and asks a question about it. Answer correctly before the timer runs out to climb the levels
            and the leaderboard.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <Link {...playTarget} className="btn btn-gold btn-lg btn-shine">
              <Play aria-hidden="true" className="size-5 fill-current" />
              Play Now
            </Link>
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

        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.94, rotate: 1.5 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 120, damping: 16 }}
          className="relative mx-auto w-full max-w-2xl"
        >
          <div className="absolute -inset-3 -z-10 rounded-[2.5rem] bg-linear-to-br from-ocean/40 via-violet/25 to-coral/20 blur-2xl" />
          <img
            src="/images/home-hero.jpg"
            alt=""
            width={1600}
            height={1200}
            fetchPriority="high"
            className="aspect-[4/3] w-full animate-float rounded-[2rem] border-4 border-white/10 object-cover shadow-soft"
          />
        </motion.div>
      </section>

      <section aria-labelledby="depths" className="mt-20">
        <h2 id="depths" className="text-3xl sm:text-4xl">
          Four depths to master
        </h2>
        <p className="mt-2 text-mist">The deeper you dive, the harder the question.</p>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {DIFFICULTIES.map((difficulty, index) => {
            const theme = DIFFICULTY_THEME[difficulty]
            return (
              <motion.li
                key={difficulty}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.06 }}
              >
                <Link
                  {...playTarget}
                  className={`group card relative block h-full overflow-hidden !p-0 transition hover:-translate-y-1 ${theme.ring}`}
                >
                  <img
                    src={theme.image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="aspect-[2/1] w-full object-cover object-right transition duration-500 group-hover:scale-105"
                  />
                  <div className="p-5">
                    <p className={`eyebrow ${theme.accent}`}>{difficulty.toLowerCase()}</p>
                    <h3 className="mt-1 text-xl">{theme.title}</h3>
                    <p className="text-sm text-mist">{theme.tagline}</p>
                  </div>
                </Link>
              </motion.li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="how-to-play" className="mt-20">
        <h2 id="how-to-play" className="text-3xl sm:text-4xl">
          How to play
        </h2>
        <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, tone, title, text }, index) => (
            <li key={title} className="card relative">
              <span
                aria-hidden="true"
                className="absolute top-4 right-5 font-display text-5xl font-bold text-white/5"
              >
                {index + 1}
              </span>
              <span
                className={`grid size-14 place-items-center rounded-2xl bg-linear-to-b ${tone} text-abyss shadow-[0_4px_0_rgb(0_0_0_/_0.35)]`}
              >
                <Icon aria-hidden="true" className="size-7" />
              </span>
              <h3 className="mt-5 text-xl">
                {index + 1}. {title}
              </h3>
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
