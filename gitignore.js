# Dependencies
node_modules/

# Environment variables and secrets
.env
.env.*
!.env.example

# Logs
logs/
*.log
npm-debug.log*
yarn-debug.log*
pnpm-debug.log*

# Build outputs
dist/
build/
out/
coverage/

# Temporary files
tmp/
temp/
*.tmp
*.temp

# Operating system
.DS_Store
Thumbs.db
Desktop.ini

# IDE and editor
.vscode/
.idea/
*.swp
*.swo

# Certificates and private keys
*.pem
*.key
*.p12
*.pfx
*.keystore
*.jks

# Local database files
*.sqlite
*.sqlite3
*.db

# Cache
.cache/
.parcel-cache/
.eslintcache

# Vercel
.vercel/

# Cloudflare
.wrangler/

# Android build files
.gradle/
android/.gradle/
android/app/build/
android/build/

# Cloudflare local Worker secrets
cloudflare/virtual-worker/.dev.vars
KLSBET_VIRTUAL_API_KEY.txt
