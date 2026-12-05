import { ArrowDownRight, ArrowRight, Clock3, Flame, Plus, ScanLine, Sparkles } from 'lucide-react'
import { getExpiryLabel, kitchenTools, pantryItems, recipes } from '../pantry/sample-data'
import './dashboard.css'

type DashboardPageProps = {
  onScanClick: () => void
}

export function DashboardPage({ onScanClick }: DashboardPageProps) {
  const expiringItems = pantryItems.filter((item) => item.daysUntilExpiry <= 2)

  return (
    <main className="dashboard" id="overview">
      <section className="welcome-row">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> YOUR KITCHEN, AT A GLANCE</p>
          <h1>Good things are<br className="mobile-break" /> in your fridge.</h1>
          <p className="welcome-copy">A few ingredients are ready for a little love. Let’s make them count.</p>
        </div>
        <button className="primary-button" type="button" onClick={onScanClick}>
          <ScanLine size={17} aria-hidden="true" />
          Scan groceries
        </button>
      </section>

      <section className="summary-grid" aria-label="Kitchen summary">
        <article className="summary-card">
          <div className="summary-top"><span className="summary-icon green"><span aria-hidden="true">🥬</span></span><span className="summary-trend">+2 this week</span></div>
          <p className="summary-label">In your pantry</p>
          <div className="summary-value">12 <span>items</span></div>
        </article>
        <article className="summary-card">
          <div className="summary-top"><span className="summary-icon peach"><Clock3 size={18} aria-hidden="true" /></span><span className="summary-attention"><span /> Use soon</span></div>
          <p className="summary-label">Expiring soon</p>
          <div className="summary-value">3 <span>items</span></div>
        </article>
        <article className="summary-card">
          <div className="summary-top"><span className="summary-icon lavender"><Sparkles size={18} aria-hidden="true" /></span><span className="summary-trend">Made for you</span></div>
          <p className="summary-label">Recipe ideas</p>
          <div className="summary-value">4 <span>to try</span></div>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel pantry-panel" id="pantry">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">DON’T LET THESE GO</p>
              <h2>Use these up first</h2>
            </div>
            <a className="text-link" href="#pantry">View pantry <ArrowRight size={15} aria-hidden="true" /></a>
          </div>
          <div className="pantry-list">
            {expiringItems.map((item) => (
              <div className="pantry-row" key={item.id}>
                <span className="food-emoji" aria-hidden="true">{item.emoji}</span>
                <span className="food-details">
                  <strong>{item.name}</strong>
                  <span>{item.amount} · {item.category}</span>
                </span>
                <span className={`expiry-badge${item.daysUntilExpiry === 0 ? ' is-today' : ''}`}>
                  <span className="expiry-dot" />
                  {getExpiryLabel(item.daysUntilExpiry)}
                </span>
              </div>
            ))}
          </div>
          <a className="pantry-footer-link" href="#pantry">See all 12 pantry items <ArrowRight size={15} aria-hidden="true" /></a>
        </article>

        <article className="panel kitchen-panel" id="kitchen">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">READY WHEN YOU ARE</p>
              <h2>Your kitchen tools</h2>
            </div>
            <a className="round-link" href="#kitchen" aria-label="Edit kitchen tools"><ArrowRight size={16} aria-hidden="true" /></a>
          </div>
          <p className="kitchen-copy">Recipes are matched to what you have at home.</p>
          <div className="tool-list">
            {kitchenTools.map((tool, index) => (
              <span className="tool-chip" key={tool}><span aria-hidden="true">{['♨', '◉', '◌', '▤'][index]}</span>{tool}</span>
            ))}
          </div>
          <a className="edit-tools-link" href="#kitchen">Edit your setup <ArrowRight size={14} aria-hidden="true" /></a>
        </article>
      </section>

      <section className="recipes-section" id="recipes">
        <div className="panel-heading recipes-heading">
          <div>
            <p className="section-kicker">A GOOD MATCH FOR YOUR PANTRY</p>
            <h2>Tonight’s possibilities</h2>
          </div>
          <a className="text-link" href="#recipes">All recipes <ArrowRight size={15} aria-hidden="true" /></a>
        </div>
        <div className="recipe-grid">
          {recipes.map((recipe, index) => (
            <article className={`recipe-card recipe-tone-${index + 1}`} key={recipe.id}>
              <div className="recipe-art" aria-hidden="true">
                <span className="recipe-emoji">{recipe.emoji}</span>
                <span className="recipe-match"><Sparkles size={12} aria-hidden="true" /> Pantry match</span>
              </div>
              <div className="recipe-content">
                <div className="recipe-title-row">
                  <h3>{recipe.name}</h3>
                  <button className="add-recipe-button" type="button" aria-label={`Save ${recipe.name}`}><Plus size={16} aria-hidden="true" /></button>
                </div>
                <p className="recipe-description">{recipe.description}</p>
                <div className="recipe-meta">
                  <span><Clock3 size={14} aria-hidden="true" /> {recipe.minutes} min</span>
                  <span><Flame size={14} aria-hidden="true" /> {recipe.calories} cal</span>
                </div>
                <p className="uses-line"><ArrowDownRight size={14} aria-hidden="true" /> Uses {recipe.uses.length} pantry ingredients</p>
              </div>
            </article>
          ))}
          <button className="add-item-card" type="button" onClick={onScanClick}>
            <span className="add-item-icon"><Plus size={19} aria-hidden="true" /></span>
            <strong>Add ingredients</strong>
            <span>Keep your pantry up to date</span>
          </button>
        </div>
      </section>
    </main>
  )
}
