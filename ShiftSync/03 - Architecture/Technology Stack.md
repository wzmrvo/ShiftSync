---
type: architecture
status: selected
---

# Technology Stack

| Layer | Selected technology |
|---|---|
| Mobile | React Native |
| Language | TypeScript |
| Framework | Expo |
| Navigation | Expo Router |
| IDE | VS Code |
| Backend | Node.js + Express |
| Database | MySQL |
| ORM | Prisma |
| Local database | SQLite |
| State management | Zustand |
| Notifications | Expo Notifications, subject to capability validation |
| Build | EAS Build APK |
| Hosting | Cloud |

## Architectural constraints
- The mobile app must never connect directly to MySQL.
- All cloud database access goes through the backend API.
- Use HTTPS.
- Keep database credentials and secrets server-side.
- The user's Windows PC must not need to remain online for production.
- Do not choose a cloud provider until cost and operational requirements are evaluated.
