# Catatoile 

**Scan it. Track it. Cook it.**

Catatoile is an AI-powered kitchen assistant that helps you waste less food. Scan the expiry date on your groceries, get notified before they go bad, and get recipe ideas based on what you actually have at home and the equipment in your kitchen, including a calorie count for every suggestion.

> **Status:** early development. Features and structure below describe the planned scope and may change.

---

## Features

- **Expiry date scanning:** take a photo of a product's date label and the app reads the date for you (OCR).
- **AI analysis:** identifies the product and its expiry date, and adds it to your pantry automatically.
- **Expiry notifications:** get a reminder when items are about to expire, so you can use them in time.
- **Recipe suggestions:** ideas based on the ingredients you have, prioritising items that expire soonest.
- **Equipment-aware:** recipes match the kitchen equipment you own (oven, air fryer, blender, etc.).
- **Calorie count:** estimated calories per recipe and per serving.

## How it works

1. **Scan:** photograph the product or its expiry date.
2. **Analyse:** AI extracts the product name and date and stores it in your pantry.
3. **Track:** Catatoile watches your pantry and sends notifications as dates approach.
4. **Cook:** it suggests recipes using what you have, what you can cook with, and what needs using up first.

## Tech stack

To be decided. Fill this in as choices are made.

| Area | Choice |
| --- | --- |
| App / frontend | TBD |
| Backend | TBD |
| OCR / AI | TBD |
| Notifications | TBD |
| Database | TBD |

## Getting started

```bash
# Clone the repository
git clone https://github.com/<your-username>/catatoile.git
cd catatoile

# Install dependencies and run
# (instructions will be added once the stack is chosen)
```

## Roadmap

- [ ] Choose tech stack and set up project structure
- [ ] Expiry date scanning (OCR)
- [ ] Pantry storage and management
- [ ] Expiry notifications
- [ ] Equipment profile
- [ ] Recipe suggestions based on pantry and equipment
- [ ] Calorie estimation
- [ ] Testing and first release

## Contributing

Contributions, ideas and feedback are welcome. Open an issue to discuss a change, then submit a pull request from a feature branch:

```bash
git switch -c feature/my-feature
```

## License

To be decided. Add a `LICENSE` file before publishing.

## Authors

- Add your names and GitHub profiles here.
