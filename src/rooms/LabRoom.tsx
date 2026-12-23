import { ArrowRight } from 'lucide-react'

const EXHIBITS = [
  {
    href: '?view=method-trial',
    name: 'Method Trial',
    title: 'Why the more complex detector was rejected',
    body: 'A Bayesian change detector and a rolling median read the same 54 invented systems. The clever one caught no more real changes and raised 41.6% more false alarms.',
  },
  {
    href: '?view=integration-shape',
    name: 'Integration Shape Atlas',
    title: 'One finding, with every number traced to its evidence',
    body: 'Two time windows compared only where the instrument saw both. Open any figure to see what supports it, what contradicts it and what would change it.',
  },
] as const

export function LabRoom() {
  return (
    <div className="lab-room">
      <header className="lab-opening">
        <h1>A pattern is only a guess until something could prove it wrong.</h1>
        <p>
          This is where readings are tested before anyone relies on them. Everything here uses invented data,
          including on your own computer.
        </p>
      </header>
      <nav aria-label="Evidence surfaces" className="exhibits">
        {EXHIBITS.map(({ body, href, name, title }) => (
          <a href={href} key={href}>
            <small>{name}</small>
            <strong>{title}</strong>
            <span>{body}</span>
            <ArrowRight aria-hidden="true" size={18} />
          </a>
        ))}
      </nav>
    </div>
  )
}
