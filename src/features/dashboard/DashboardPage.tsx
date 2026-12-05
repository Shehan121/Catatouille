import { Clock3, Leaf, Milk, ScanLine } from 'lucide-react'
import { getExpiryLabel, kitchenTools, pantryItems, recipes } from '../pantry/sample-data'
import './dashboard.css'

type DashboardPageProps = {
  onScanClick: () => void
}

export function DashboardPage({ onScanClick }: DashboardPageProps) {
  const expiringItems = pantryItems
    .filter((item) => item.daysUntilExpiry <= 2)
    .sort((first, second) => first.daysUntilExpiry - second.daysUntilExpiry)
  const firstItem = expiringItems[0]
  const firstItemDue = firstItem ? getExpiryLabel(firstItem.daysUntilExpiry).toLowerCase() : ''
  const pantryNames = new Map(pantryItems.map((item) => [item.id, item.name]))

  return (
    <main className="dashboard" id="overview">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">First to use</p>
          <h1>{firstItem ? `Use ${firstItem.name.toLowerCase()} ${firstItemDue}` : 'No items due soon'}</h1>
          <p className="welcome-copy">
            {expiringItems.length} pantry {expiringItems.length === 1 ? 'item is' : 'items are'} due within 2 days
          </p>
        </div>
        <button className="primary-button" type="button" onClick={onScanClick}>
          <ScanLine size={17} strokeWidth={1.7} aria-hidden="true" />
          Scan groceries
        </button>
      </section>

      <section className="summary-row" aria-label="Pantry summary">
        <div className="summary-item">
          <strong>{pantryItems.length}</strong>
          <span>Pantry items</span>
        </div>
        <div className="summary-item">
          <strong>{expiringItems.length}</strong>
          <span>Due in 2 days</span>
        </div>
        <div className="summary-item">
          <strong>{recipes.length}</strong>
          <span>Recipe ideas</span>
        </div>
      </section>

      <section className="content-grid">
        <article className="pantry-panel" id="pantry">
          <div className="section-heading">
            <div>
              <h2>Use soon</h2>
              <p>Ordered by use-by date</p>
            </div>
            <span className="item-total">{expiringItems.length} items</span>
          </div>
          <div className="pantry-table" role="table" aria-label="Ingredients nearing their use-by date">
            <div className="pantry-table-head" role="row">
              <span role="columnheader">Ingredient</span>
              <span role="columnheader">Amount</span>
              <span role="columnheader">Use by</span>
            </div>
            {expiringItems.map((item) => {
              const CategoryIcon = item.category === 'Dairy' ? Milk : Leaf

              return (
                <div className="pantry-row" role="row" key={item.id}>
                  <span className="ingredient-name" role="cell">
                    <CategoryIcon size={17} strokeWidth={1.6} aria-hidden="true" />
                    <span>
                      <strong>{item.name}</strong>
                      <small>{item.category}</small>
                    </span>
                  </span>
                  <span className="ingredient-amount" role="cell">{item.amount}</span>
                  <span className={`ingredient-date${item.daysUntilExpiry === 0 ? ' is-today' : ''}`} role="cell">
                    {item.daysUntilExpiry === 0 && <span className="date-mark" aria-hidden="true" />}
                    {getExpiryLabel(item.daysUntilExpiry)}
                  </span>
                </div>
              )
            })}
          </div>
          {expiringItems.length === 0 && <p className="empty-note">No ingredients are due in the next two days</p>}
        </article>

        <aside className="equipment-panel" id="kitchen">
          <div className="section-heading">
            <div>
              <h2>Kitchen equipment</h2>
              <p>Used to match recipe ideas</p>
            </div>
          </div>
          <ul className="equipment-list">
            {kitchenTools.map((tool) => <li key={tool}>{tool}</li>)}
          </ul>
        </aside>
      </section>

      <section className="recipes-section" id="recipes">
        <div className="section-heading">
          <div>
            <h2>Ideas from your pantry</h2>
            <p>Recipes that use ingredients you already have</p>
          </div>
        </div>
        <div className="recipe-list">
          {recipes.map((recipe, index) => (
            <article className="recipe-row" key={recipe.id}>
              <span className="recipe-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <div className="recipe-copy">
                <h3>{recipe.name}</h3>
                <p>{recipe.description}</p>
                <span className="recipe-ingredients">
                  {recipe.uses.map((id) => pantryNames.get(id) ?? id).join(' · ')}
                </span>
              </div>
              <div className="recipe-meta">
                <span><Clock3 size={15} strokeWidth={1.6} aria-hidden="true" /> {recipe.minutes} min</span>
                <span>{recipe.estimatedCaloriesPerServing} kcal / serving*</span>
              </div>
            </article>
          ))}
        </div>
        <p className="nutrition-note">*Calorie counts are estimates</p>
      </section>
    </main>
  )
}
