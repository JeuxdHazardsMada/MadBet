name: MadBet automatic version bump
on:
  push:
    branches: [main, master]
permissions:
  contents: write
jobs:
  bump-version:
    if: ${{ !contains(github.event.head_commit.message, '[skip-version]') }}
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          token: ${{ secrets.GITHUB_TOKEN }}
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Increment app version
        run: node scripts/bump-version.js
      - name: Commit version update
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add manifest.json index.html app/index.html
          git diff --cached --quiet || (git commit -m "chore: bump MadBet app version [skip-version]" && git push)
